from datetime import timedelta

from django.utils import timezone

from apps.bookings.models import Booking, TeachingSession
from apps.core.models import Notification
from conftest import booking_payload, client_for, make_parent, make_teacher, make_user, slot

B = "/api/v1/bookings/"


def create(parent, teacher, child, ref, **over):
    r = client_for(parent.user).post(B, booking_payload(teacher, child, ref, **over), format="json")
    assert r.status_code == 201, r.data
    return r.data


def pay(parent, booking_id):
    c = client_for(parent.user)
    p = c.post("/api/v1/payments/", {"booking": booking_id, "method": "wave"}, HTTP_IDEMPOTENCY_KEY="k-" + booking_id)
    assert p.status_code == 201, p.data
    r = c.post(f"/api/v1/payments/{p.data['id']}/sandbox-complete/")
    assert r.data["status"] == "succeeded"
    return r.data


def make_startable(booking_id):
    now = timezone.now()
    TeachingSession.objects.filter(booking_id=booking_id).update(starts_at=now, ends_at=now + timedelta(hours=1))


def test_full_journey(ref, teacher, family):
    parent, child = family
    pc, tc = client_for(parent.user), client_for(teacher.user)
    b = create(parent, teacher, child, ref)
    assert b["status"] == "pending" and b["total_amount"] == 6000  # 4000 FCFA/h × 1 h 30
    sid = b["sessions"][0]["id"]
    assert b["sessions"][0]["confirmation_code"] is None
    assert Notification.objects.filter(user=teacher.user, kind="booking.requested").exists()

    # l'enseignant ne voit pas l'adresse avant le paiement
    assert tc.get(f"{B}{b['id']}/").data["home_address"] is None
    assert tc.post(f"/api/v1/sessions/{sid}/start/").status_code == 400
    assert tc.post(f"{B}{b['id']}/accept/").data["status"] == "accepted"
    pay(parent, b["id"])

    seen_by_teacher = tc.get(f"{B}{b['id']}/").data
    assert seen_by_teacher["status"] == "confirmed" and seen_by_teacher["home_address"] == "12 rue Privée"
    assert seen_by_teacher["sessions"][0]["confirmation_code"] is None
    code = pc.get(f"{B}{b['id']}/").data["sessions"][0]["confirmation_code"]
    assert len(code) == 6

    assert tc.post(f"/api/v1/sessions/{sid}/start/").status_code == 400  # trop tôt
    make_startable(b["id"])
    assert pc.post(f"/api/v1/sessions/{sid}/start/").status_code == 403  # réservé à l'enseignant
    assert tc.post(f"/api/v1/sessions/{sid}/start/").data["status"] == "in_progress"
    wrong = "000000" if code != "000000" else "111111"
    assert tc.post(f"/api/v1/sessions/{sid}/end/", {"code": wrong}).status_code == 400
    assert TeachingSession.objects.get(pk=sid).failed_code_attempts == 1
    assert tc.post(f"/api/v1/sessions/{sid}/end/", {"code": code}).data["status"] == "completed"
    assert Booking.objects.get(pk=b["id"]).status == "completed"

    report = {"chapters_covered": "Théorème de Thalès", "summary": "Bonne séance", "student_engagement": 4}
    assert tc.post(f"/api/v1/sessions/{sid}/report/", report).status_code == 201
    assert tc.post(f"/api/v1/sessions/{sid}/report/", report).status_code == 400
    assert pc.get(f"/api/v1/sessions/{sid}/").data["report"]["chapters_covered"] == "Théorème de Thalès"

    review = {"punctuality": 5, "pedagogy": 4, "communication": 5, "professionalism": 4, "comment": "Très bien"}
    assert tc.post(f"{B}{b['id']}/review/", review).status_code == 403
    assert pc.post(f"{B}{b['id']}/review/", review).status_code == 201
    assert pc.post(f"{B}{b['id']}/review/", review).status_code == 400
    teacher.refresh_from_db()
    assert float(teacher.rating_avg) == 4.5 and teacher.rating_count == 1
    assert client_for().get(f"/api/v1/teachers/{teacher.id}/reviews/").data["count"] == 1

    earnings = tc.get("/api/v1/teacher/earnings/").data
    assert earnings == {**earnings, "gross": 6000, "commission": 720, "net": 5280, "available": 5280}


def test_code_attempts_are_capped(ref, teacher, family):
    parent, child = family
    b = create(parent, teacher, child, ref)
    tc = client_for(teacher.user)
    tc.post(f"{B}{b['id']}/accept/")
    pay(parent, b["id"])
    make_startable(b["id"])
    s = TeachingSession.objects.get(booking_id=b["id"])
    tc.post(f"/api/v1/sessions/{s.id}/start/")
    wrong = "000000" if s.confirmation_code != "000000" else "111111"
    for _ in range(5):
        assert tc.post(f"/api/v1/sessions/{s.id}/end/", {"code": wrong}).status_code == 400
    assert tc.post(f"/api/v1/sessions/{s.id}/end/", {"code": s.confirmation_code}).status_code == 403


def test_bookings_are_isolated_between_users(ref, teacher, family):
    parent, child = family
    b = create(parent, teacher, child, ref)
    other_parent, other_child = make_parent(ref)
    other_teacher = make_teacher(ref, name="Autre")
    for user in (other_parent.user, other_teacher.user, make_user("parent")):
        c = client_for(user)
        assert c.get(f"{B}{b['id']}/").status_code == 404
        assert c.get(B).data["count"] == 0
        assert c.post(f"{B}{b['id']}/accept/").status_code == 404
        assert c.post(f"{B}{b['id']}/cancel/").status_code == 404
        assert c.get(f"/api/v1/sessions/{b['sessions'][0]['id']}/").status_code == 404
    assert client_for(parent.user).delete(f"/api/v1/parent/children/{child.id}/").status_code == 400
    # impossible de réserver pour l'enfant d'un autre parent
    r = client_for(other_parent.user).post(B, booking_payload(teacher, child, ref), format="json")
    assert r.status_code == 400 and "student" in r.data


def test_booking_validation(ref, teacher, family):
    parent, child = family
    c = client_for(parent.user)

    def post(**over):
        return c.post(B, booking_payload(teacher, child, ref, **over), format="json")

    assert "subject" in post(subject=ref.anglais.id).data
    assert "mode" in post(mode="online").data
    assert "sessions" in post(sessions=[slot(), slot(4)]).data
    assert "sessions" in post(kind="package", sessions=[slot()]).data
    assert post(sessions=[{"starts_at": timezone.now().isoformat(), "duration_minutes": 60}]).status_code == 400
    assert post(sessions=[slot(minutes=10)]).status_code == 400
    assert post(kind="package", sessions=[slot(3, 120), slot(3, 60)]).status_code == 400  # chevauchement
    assert client_for(teacher.user).post(B, booking_payload(teacher, child, ref), format="json").status_code == 403
    assert post(kind="package", sessions=[slot(3), slot(5)]).data["total_amount"] == 12000


def test_teacher_cannot_be_double_booked(ref, teacher, family):
    parent, child = family
    first = create(parent, teacher, child, ref)
    second = create(parent, teacher, child, ref)  # deux demandes concurrentes en attente sont permises
    tc = client_for(teacher.user)
    assert tc.post(f"{B}{first['id']}/accept/").status_code == 200
    assert tc.post(f"{B}{second['id']}/accept/").status_code == 400
    r = client_for(parent.user).post(B, booking_payload(teacher, child, ref), format="json")
    assert r.status_code == 400


def test_decline_and_cancel_rules(ref, teacher, family):
    parent, child = family
    pc, tc = client_for(parent.user), client_for(teacher.user)
    b = create(parent, teacher, child, ref)
    assert pc.post(f"{B}{b['id']}/decline/").status_code == 403
    assert tc.post(f"{B}{b['id']}/decline/", {"reason": "Indisponible"}).data["status"] == "declined"
    assert tc.post(f"{B}{b['id']}/accept/").status_code == 400

    b = create(parent, teacher, child, ref, sessions=[slot(5)])
    tc.post(f"{B}{b['id']}/accept/")
    pay(parent, b["id"])
    r = pc.post(f"{B}{b['id']}/cancel/", {"reason": "Empêchement"})
    assert r.data["status"] == "cancelled" and r.data["sessions"][0]["status"] == "cancelled"
    from apps.payments.models import Refund
    assert Refund.objects.filter(payment__booking_id=b["id"], status="requested", amount=6000).exists()

    # moins de 24 h avant la séance : plus d'annulation gratuite par le parent
    b = create(parent, teacher, child, ref, sessions=[slot(7)])
    tc.post(f"{B}{b['id']}/accept/")
    pay(parent, b["id"])
    soon = timezone.now() + timedelta(hours=3)
    TeachingSession.objects.filter(booking_id=b["id"]).update(starts_at=soon, ends_at=soon + timedelta(hours=1))
    assert pc.post(f"{B}{b['id']}/cancel/").status_code == 400
