from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.bookings.models import Booking, TeachingSession
from apps.core.services import audit, notify

from .models import Commission, Invoice, Payment, Payout, Refund, WebhookEvent
from .providers import get_provider

MIN_PAYOUT = 1000


def initiate_payment(booking, payer, method, idempotency_key):
    existing = Payment.objects.filter(payer=payer, idempotency_key=idempotency_key).first()
    if existing:
        if existing.booking_id != booking.id:
            raise ValidationError("Cette clé d'idempotence a déjà servi pour une autre réservation.")
        return existing, False
    if booking.status != Booking.Status.ACCEPTED:
        raise ValidationError("Cette réservation n'est pas en attente de paiement.")
    provider = get_provider()
    payment = Payment(booking=booking, payer=payer, amount=booking.total_amount, currency=booking.currency,
                      method=method, provider=provider.name, idempotency_key=idempotency_key,
                      is_test=provider.is_test)
    payment.provider_reference, payment.checkout_url = provider.initiate(payment)
    payment.save()
    audit("payment.initiate", actor=payer, target=payment, amount=payment.amount, method=method)
    return payment, True


def handle_event(provider_name, event, raw_payload):
    """Applique une notification fournisseur authentifiée. Idempotent et protégé contre les montants falsifiés."""
    try:
        with transaction.atomic():
            log = WebhookEvent.objects.create(provider=provider_name, event_id=event.event_id, payload=raw_payload)
    except IntegrityError:
        return "duplicate"
    with transaction.atomic():
        payment = (Payment.objects.select_for_update()
                   .filter(provider=provider_name, provider_reference=event.reference).first())
        if payment is None:
            return "unknown_payment"
        if payment.status != Payment.Status.PENDING:
            return "already_final"
        if event.status != "succeeded":
            payment.status = Payment.Status.FAILED
            payment.save(update_fields=["status", "updated_at"])
            result = "failed"
        elif event.amount != payment.amount or event.currency != payment.currency:
            audit("payment.amount_mismatch", target=payment, expected=payment.amount, received=event.amount)
            return "amount_mismatch"
        else:
            booking = Booking.objects.select_for_update().get(pk=payment.booking_id)
            if booking.status != Booking.Status.ACCEPTED:
                # Réservation annulée ou déjà payée entre-temps : fonds à rembourser par les opérations.
                payment.status, payment.paid_at = Payment.Status.SUCCEEDED, timezone.now()
                try:
                    with transaction.atomic():
                        payment.save(update_fields=["status", "paid_at", "updated_at"])
                except IntegrityError:
                    payment.status = Payment.Status.FAILED
                    payment.save(update_fields=["status", "updated_at"])
                Refund.objects.create(payment=payment, amount=payment.amount,
                                      reason="Paiement reçu pour une réservation non payable.")
                audit("payment.orphan", target=payment, booking_status=booking.status)
                result = "refund_requested"
            else:
                payment.status, payment.paid_at = Payment.Status.SUCCEEDED, timezone.now()
                payment.save(update_fields=["status", "paid_at", "updated_at"])
                booking.status = Booking.Status.CONFIRMED
                booking.save(update_fields=["status", "updated_at"])
                Commission.objects.create(payment=payment, rate=booking.commission_rate,
                                          amount=round(Decimal(payment.amount) * booking.commission_rate))
                Invoice.objects.create(payment=payment, amount=payment.amount, currency=payment.currency)
                notify(booking.parent.user, "payment.succeeded", "Paiement confirmé",
                       "Votre réservation est confirmée.", booking_id=str(booking.id))
                notify(booking.teacher.user, "booking.confirmed", "Réservation confirmée",
                       "Le parent a réglé la réservation.", booking_id=str(booking.id))
                audit("payment.succeeded", target=payment, amount=payment.amount)
                result = "succeeded"
        log.processed = True
        log.save(update_fields=["processed"])
    return result


def request_refund_for_cancellation(booking, reason):
    payment = booking.payments.filter(status=Payment.Status.SUCCEEDED).first()
    if payment:
        Refund.objects.create(payment=payment, amount=payment.amount, reason=reason or "Annulation")


def teacher_earnings(teacher):
    """Gains nets = séances réalisées et payées, commission déduite ; moins les retraits demandés ou versés."""
    sessions = TeachingSession.objects.filter(
        booking__teacher=teacher, status=TeachingSession.Status.COMPLETED,
        booking__payments__status=Payment.Status.SUCCEEDED,
    ).select_related("booking")
    gross = sum(s.price for s in sessions)
    net = sum(round(s.price * (1 - s.booking.commission_rate)) for s in sessions)

    def total(status):
        return teacher.payouts.filter(status=status).aggregate(t=Sum("amount"))["t"] or 0

    paid, requested = total(Payout.Status.PAID), total(Payout.Status.REQUESTED)
    return {"currency": teacher.currency, "gross": gross, "commission": gross - net, "net": net,
            "paid_out": paid, "payout_pending": requested, "available": net - paid - requested,
            "completed_sessions": len(sessions)}


@transaction.atomic
def request_payout(teacher, amount, operator, phone):
    # Verrou sur le profil : deux demandes simultanées ne peuvent pas dépasser le solde.
    type(teacher).objects.select_for_update().get(pk=teacher.pk)
    if amount < MIN_PAYOUT:
        raise ValidationError({"amount": f"Le retrait minimum est de {MIN_PAYOUT} {teacher.currency}."})
    if amount > teacher_earnings(teacher)["available"]:
        raise ValidationError({"amount": "Montant supérieur à votre solde disponible."})
    return Payout.objects.create(teacher=teacher, amount=amount, currency=teacher.currency, operator=operator,
                                 phone=phone)
