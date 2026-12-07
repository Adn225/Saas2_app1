from datetime import timedelta

from django.utils import timezone

from apps.bookings.models import Booking
from apps.core.models import Notification
from apps.messaging.models import Conversation, SafetyReport
from conftest import client_for, make_parent, make_teacher, make_user

C = "/api/v1/conversations/"


def open_conv(parent, teacher):
    r = client_for(parent.user).post(C, {"teacher": str(teacher.id)})
    assert r.status_code == 200, r.data
    return r.data["id"]


def test_conversation_flow_unread_and_notifications(ref, teacher, family):
    parent, _ = family
    pc, tc = client_for(parent.user), client_for(teacher.user)
    cid = open_conv(parent, teacher)
    assert open_conv(parent, teacher) == cid  # un seul fil par binôme
    # fil vide : invisible pour l'enseignant, qui ne peut pas écrire le premier
    assert tc.get(C, {"as": "teacher"}).data["count"] == 0
    assert tc.post(f"{C}{cid}/messages/", {"body": "Bonjour"}).status_code == 400

    assert pc.post(f"{C}{cid}/messages/", {"body": "  Bonjour, êtes-vous disponible le mercredi ?  "}).data["id"]
    assert pc.post(f"{C}{cid}/messages/", {"body": "Pour ma fille en 3e."}).status_code == 201
    assert pc.post(f"{C}{cid}/messages/", {"body": "   "}).status_code == 400
    assert Notification.objects.filter(user=teacher.user, kind="message.new").count() == 1  # pas une par message

    conv = tc.get(C, {"as": "teacher"}).data["results"][0]
    assert conv["unread_count"] == 2 and conv["my_role"] == "teacher" and conv["last_message"] == "Pour ma fille en 3e."
    assert pc.get(C).data["results"][0]["unread_count"] == 0
    msgs = tc.get(f"{C}{cid}/messages/").data["results"]
    assert [m["body"] for m in msgs] == ["Bonjour, êtes-vous disponible le mercredi ?", "Pour ma fille en 3e."]
    assert [m["mine"] for m in msgs] == [False, False]
    assert tc.post(f"{C}{cid}/read/").status_code == 204
    assert tc.get(C).data["results"][0]["unread_count"] == 0

    reply = tc.post(f"{C}{cid}/messages/", {"body": "Oui, à 16 h."}).data
    assert pc.get(C).data["results"][0]["unread_count"] == 1
    newer = pc.get(f"{C}{cid}/messages/", {"after": msgs[-1]["created_at"]}).data["results"]
    assert [m["id"] for m in newer] == [reply["id"]]
    assert pc.get(f"{C}{cid}/messages/", {"after": "hier"}).status_code == 400


def test_conversations_are_private(ref, teacher, family):
    parent, _ = family
    cid = open_conv(parent, teacher)
    client_for(parent.user).post(f"{C}{cid}/messages/", {"body": "Bonjour"})
    other_parent, _ = make_parent(ref)
    for user in (other_parent.user, make_teacher(ref, name="Autre").user, make_user("ops_admin")):
        c = client_for(user)
        assert c.get(C).data["count"] == 0
        for call in (c.get(f"{C}{cid}/"), c.get(f"{C}{cid}/messages/"), c.post(f"{C}{cid}/messages/", {"body": "x"}),
                     c.post(f"{C}{cid}/read/"), c.post(f"{C}{cid}/report/", {"reason": "other"})):
            assert call.status_code == 404
    assert client_for().get(C).status_code == 401
    # seul un parent ouvre un fil, et seulement vers un profil publié
    assert client_for(teacher.user).post(C, {"teacher": str(teacher.id)}).status_code == 403
    teacher.is_published = False
    teacher.save()
    assert client_for(other_parent.user).post(C, {"teacher": str(teacher.id)}).status_code == 400


def test_contact_details_blocked_until_booking_is_paid(ref, teacher, family):
    parent, child = family
    pc, tc = client_for(parent.user), client_for(teacher.user)
    cid = open_conv(parent, teacher)
    assert pc.post(f"{C}{cid}/messages/", {"body": "Bonjour, cours en 2026 pour 2 enfants ?"}).status_code == 201
    for body in ("Appelez-moi au 07 08 09 10 11", "mon numéro : +225-0708091011", "écrivez à awa.b@example.com"):
        r = tc.post(f"{C}{cid}/messages/", {"body": body})
        assert r.status_code == 400 and "body" in r.data, body
    assert pc.get(C).data["results"][0]["contacts_unlocked"] is False
    now = timezone.now()
    Booking.objects.create(parent=parent, student=child, teacher=teacher, subject=ref.maths, status="confirmed",
                           hourly_rate=4000, total_amount=4000, commission_rate="0.12")
    assert tc.post(f"{C}{cid}/messages/", {"body": "Mon numéro : 07 08 09 10 11"}).status_code == 201
    assert pc.get(C).data["results"][0]["contacts_unlocked"] is True
    assert now < Conversation.objects.get().last_message_at + timedelta(seconds=5)


def test_cannot_message_suspended_user(ref, teacher, family):
    parent, _ = family
    cid = open_conv(parent, teacher)
    teacher.user.status = "suspended"
    teacher.user.save()
    assert client_for(parent.user).post(f"{C}{cid}/messages/", {"body": "Bonjour"}).status_code == 400


def test_report_is_confidential_and_handled_by_ops(ref, teacher, family):
    parent, _ = family
    pc = client_for(parent.user)
    cid = open_conv(parent, teacher)
    mid = pc.post(f"{C}{cid}/messages/", {"body": "Bonjour"}).data["id"]
    client_for(teacher.user).post(f"{C}{cid}/messages/", {"body": "Payez-moi directement en espèces."})
    before = Notification.objects.filter(user=teacher.user).count()
    assert pc.post(f"{C}{cid}/report/", {"reason": "nimporte"}).status_code == 400
    r = pc.post(f"{C}{cid}/report/", {"reason": "off_platform", "details": "Paiement direct demandé", "message": mid})
    assert r.status_code == 201
    assert Notification.objects.filter(user=teacher.user).count() == before  # l'autre partie n'est pas avertie

    bo = "/api/v1/backoffice/safety-reports/"
    assert client_for(teacher.user).get(bo).status_code == 403
    ops = client_for(make_user("ops_admin"))
    assert ops.get("/api/v1/backoffice/kpis/").data["safety_reports_open"] == 1
    item = ops.get(bo, {"status": "open"}).data["results"][0]
    assert item["reason"] == "off_platform" and len(item["messages"]) == 2 and item["reported_message_id"] == mid
    assert item["messages"][1] == {**item["messages"][1], "from": "teacher"}
    url = f"{bo}{item['id']}/decision/"
    assert ops.post(url, {"decision": "resolved"}).status_code == 400  # note obligatoire
    assert ops.post(url, {"decision": "resolved", "note": "Enseignant averti"}).data["status"] == "resolved"
    assert ops.post(url, {"decision": "dismissed", "note": "x"}).status_code == 400
    assert SafetyReport.objects.get().handled_by is not None
