import json

from apps.bookings.models import Booking
from apps.payments.models import Commission, Invoice, Payment, WebhookEvent
from apps.payments.providers import sign
from apps.payments.services import request_payout
from conftest import booking_payload, client_for, make_parent, make_user

P, HOOK = "/api/v1/payments/", "/api/v1/payments/webhooks/sandbox/"


def accepted_booking(ref, teacher, family):
    parent, child = family
    r = client_for(parent.user).post("/api/v1/bookings/", booking_payload(teacher, child, ref), format="json")
    client_for(teacher.user).post(f"/api/v1/bookings/{r.data['id']}/accept/")
    return parent, r.data["id"]


def initiate(parent, booking_id, key="key-12345678", method="orange_money"):
    return client_for(parent.user).post(P, {"booking": booking_id, "method": method}, HTTP_IDEMPOTENCY_KEY=key)


def webhook(client, payment, **over):
    payload = {"event_id": "evt-1", "reference": payment.provider_reference, "status": "succeeded",
               "amount": payment.amount, "currency": "XOF", **over}
    body = json.dumps(payload).encode()
    signature = over.pop("signature", None) or sign(body)
    return client.post(HOOK, body, content_type="application/json", HTTP_X_SIGNATURE=signature)


def test_cannot_pay_before_teacher_accepts(ref, teacher, family):
    parent, child = family
    r = client_for(parent.user).post("/api/v1/bookings/", booking_payload(teacher, child, ref), format="json")
    assert initiate(parent, r.data["id"]).status_code == 400


def test_idempotency_key_required_and_replayed(ref, teacher, family):
    parent, bid = accepted_booking(ref, teacher, family)
    assert client_for(parent.user).post(P, {"booking": bid, "method": "wave"}).status_code == 400
    first = initiate(parent, bid)
    again = initiate(parent, bid)
    assert first.status_code == 201 and again.status_code == 200 and first.data["id"] == again.data["id"]
    assert first.data["is_test"] is True and first.data["amount"] == 6000
    assert Payment.objects.count() == 1


def test_only_the_booking_parent_can_pay(ref, teacher, family):
    _, bid = accepted_booking(ref, teacher, family)
    stranger, _ = make_parent(ref)
    assert initiate(stranger, bid).status_code == 404
    assert initiate(type("X", (), {"user": teacher.user}), bid).status_code == 404


def test_webhook_confirms_booking_once(anon, ref, teacher, family):
    parent, bid = accepted_booking(ref, teacher, family)
    payment = Payment.objects.get(pk=initiate(parent, bid).data["id"])
    assert webhook(anon, payment, signature="bad").status_code == 400
    assert Booking.objects.get(pk=bid).status == "accepted"
    assert webhook(anon, payment).data == {"result": "succeeded"}
    assert webhook(anon, payment).data == {"result": "duplicate"}
    assert webhook(anon, payment, event_id="evt-2").data == {"result": "already_final"}
    assert Booking.objects.get(pk=bid).status == "confirmed"
    assert Commission.objects.get().amount == 720 and Invoice.objects.count() == 1
    assert WebhookEvent.objects.count() == 2
    r = client_for(parent.user).get(P)
    assert r.data["results"][0]["invoice_number"].startswith("EL-")


def test_webhook_rejects_tampered_amount_and_reports_failure(anon, ref, teacher, family):
    parent, bid = accepted_booking(ref, teacher, family)
    payment = Payment.objects.get(pk=initiate(parent, bid).data["id"])
    assert webhook(anon, payment, amount=10).data == {"result": "amount_mismatch"}
    assert Booking.objects.get(pk=bid).status == "accepted"
    assert webhook(anon, payment, event_id="evt-2", status="failed").data == {"result": "failed"}
    payment.refresh_from_db()
    assert payment.status == "failed"
    # une nouvelle tentative reste possible avec une autre clé
    assert initiate(parent, bid, key="key-second-try").status_code == 201


def test_second_successful_payment_is_refunded_not_double_counted(anon, ref, teacher, family):
    parent, bid = accepted_booking(ref, teacher, family)
    p1 = Payment.objects.get(pk=initiate(parent, bid, key="key-aaaaaaaa").data["id"])
    p2 = Payment.objects.get(pk=initiate(parent, bid, key="key-bbbbbbbb").data["id"])
    assert webhook(anon, p1).data == {"result": "succeeded"}
    assert webhook(anon, p2, event_id="evt-2").data == {"result": "refund_requested"}
    assert Payment.objects.filter(status="succeeded").count() == 1
    assert Commission.objects.count() == 1
    assert p2.refunds.count() == 1


def test_sandbox_completion_unavailable_when_disabled(ref, teacher, family, settings):
    parent, bid = accepted_booking(ref, teacher, family)
    pid = initiate(parent, bid).data["id"]
    settings.PAYMENTS_SANDBOX_ENABLED = False
    assert client_for(parent.user).post(f"{P}{pid}/sandbox-complete/").status_code == 404
    assert Booking.objects.get(pk=bid).status == "accepted"
    assert initiate(parent, bid, key="key-other-one").status_code == 503


def test_payout_cannot_exceed_balance(ref, teacher):
    c = client_for(teacher.user)
    url = "/api/v1/teacher/payouts/"
    data = {"amount": 5000, "operator": "wave", "phone": "+2250700000001"}
    assert c.post(url, data).status_code == 400  # solde nul
    assert c.post(url, {**data, "operator": "card"}).status_code == 400
    assert c.post(url, {**data, "phone": "07000"}).status_code == 400
    assert client_for(make_user("parent")).get(url).status_code == 403
    import pytest
    from rest_framework.exceptions import ValidationError
    with pytest.raises(ValidationError):
        request_payout(teacher, 500, "wave", "+2250700000001")
