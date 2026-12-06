"""Règles métier des réservations. Les vues restent minces ; toute transition passe par ici."""
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import Avg, Count
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.core.services import audit, notify

from .models import Booking, SessionReport, TeacherReview, TeachingSession

FREE_CANCELLATION_HOURS = 24
EARLY_START_MINUTES = 30
MAX_CODE_ATTEMPTS = 5


def teacher_conflicts(teacher, starts_at, ends_at, exclude_booking=None):
    qs = TeachingSession.objects.filter(
        booking__teacher=teacher,
        booking__status__in=Booking.ACTIVE,
        status__in=[TeachingSession.Status.SCHEDULED, TeachingSession.Status.IN_PROGRESS],
        starts_at__lt=ends_at,
        ends_at__gt=starts_at,
    )
    if exclude_booking:
        qs = qs.exclude(booking=exclude_booking)
    return qs.exists()


@transaction.atomic
def create_booking(parent, *, teacher, student, subject, kind, mode, note, slots):
    """slots : liste de (starts_at, duration_minutes), déjà validés par le sérialiseur."""
    total = 0
    sessions = []
    for starts_at, minutes in sorted(slots):
        ends_at = starts_at + timedelta(minutes=minutes)
        if sessions and starts_at < sessions[-1][1]:
            raise ValidationError("Les séances demandées se chevauchent.")
        if teacher_conflicts(teacher, starts_at, ends_at):
            raise ValidationError("L'enseignant n'est pas disponible sur l'un des créneaux choisis.")
        price = round(teacher.hourly_rate * minutes / 60)
        sessions.append((starts_at, ends_at, price))
        total += price
    booking = Booking.objects.create(
        parent=parent, student=student, teacher=teacher, subject=subject, kind=kind, mode=mode, note=note,
        hourly_rate=teacher.hourly_rate, currency=teacher.currency, total_amount=total,
        commission_rate=Decimal(str(settings.PLATFORM_COMMISSION_RATE)),
    )
    TeachingSession.objects.bulk_create(
        [TeachingSession(booking=booking, starts_at=s, ends_at=e, price=p) for s, e, p in sessions]
    )
    notify(teacher.user, "booking.requested", "Nouvelle demande de cours",
           f"{subject.name} pour {student.first_name}.", booking_id=str(booking.id))
    return booking


def _locked(booking):
    return Booking.objects.select_for_update().get(pk=booking.pk)


@transaction.atomic
def accept_booking(booking, user):
    booking = _locked(booking)
    if booking.status != Booking.Status.PENDING:
        raise ValidationError("Cette demande n'est plus en attente.")
    for s in booking.sessions.all():
        if s.starts_at <= timezone.now():
            raise ValidationError("Un créneau demandé est déjà passé.")
        if teacher_conflicts(booking.teacher, s.starts_at, s.ends_at, exclude_booking=booking):
            raise ValidationError("Vous avez déjà un cours sur l'un de ces créneaux.")
    booking.status = Booking.Status.ACCEPTED
    booking.save(update_fields=["status", "updated_at"])
    notify(booking.parent.user, "booking.accepted", "Demande acceptée",
           "Réglez la réservation pour la confirmer.", booking_id=str(booking.id))
    audit("booking.accept", actor=user, target=booking)
    return booking


@transaction.atomic
def decline_booking(booking, user, reason=""):
    booking = _locked(booking)
    if booking.status != Booking.Status.PENDING:
        raise ValidationError("Cette demande n'est plus en attente.")
    booking.status, booking.status_reason = Booking.Status.DECLINED, reason
    booking.save(update_fields=["status", "status_reason", "updated_at"])
    notify(booking.parent.user, "booking.declined", "Demande refusée", reason, booking_id=str(booking.id))
    return booking


@transaction.atomic
def cancel_booking(booking, user, reason=""):
    """Annulation par le parent ou l'enseignant. Une réservation payée ouvre une demande de remboursement."""
    from apps.payments.services import request_refund_for_cancellation

    booking = _locked(booking)
    by_parent = booking.parent.user_id == user.id
    if booking.status not in (Booking.Status.PENDING, Booking.Status.ACCEPTED, Booking.Status.CONFIRMED):
        raise ValidationError("Cette réservation ne peut plus être annulée.")
    sessions = list(booking.sessions.all())
    if booking.status == Booking.Status.CONFIRMED:
        if any(s.status != TeachingSession.Status.SCHEDULED for s in sessions):
            raise ValidationError("Des séances ont déjà eu lieu : contactez l'assistance pour un litige.")
        first = min(s.starts_at for s in sessions)
        if by_parent and first - timezone.now() < timedelta(hours=FREE_CANCELLATION_HOURS):
            raise ValidationError(
                f"L'annulation gratuite n'est possible que {FREE_CANCELLATION_HOURS} h avant la première séance."
            )
        request_refund_for_cancellation(booking, reason)
    booking.status, booking.status_reason = Booking.Status.CANCELLED, reason
    booking.save(update_fields=["status", "status_reason", "updated_at"])
    booking.sessions.update(status=TeachingSession.Status.CANCELLED)
    other = booking.teacher.user if by_parent else booking.parent.user
    notify(other, "booking.cancelled", "Réservation annulée", reason, booking_id=str(booking.id))
    audit("booking.cancel", actor=user, target=booking, by="parent" if by_parent else "teacher")
    return booking


@transaction.atomic
def start_session(session, user):
    session = TeachingSession.objects.select_for_update().select_related("booking").get(pk=session.pk)
    if session.booking.status != Booking.Status.CONFIRMED:
        raise ValidationError("La réservation doit être confirmée (payée) avant de démarrer une séance.")
    if session.status != TeachingSession.Status.SCHEDULED:
        raise ValidationError("Cette séance ne peut pas être démarrée.")
    now = timezone.now()
    if now < session.starts_at - timedelta(minutes=EARLY_START_MINUTES):
        raise ValidationError(f"La séance ne peut démarrer que {EARLY_START_MINUTES} min avant l'heure prévue.")
    session.status, session.started_at = TeachingSession.Status.IN_PROGRESS, now
    session.save(update_fields=["status", "started_at", "updated_at"])
    notify(session.booking.parent.user, "session.started", "La séance a commencé", session_id=str(session.id))
    return session


@transaction.atomic
def end_session(session, user, code):
    session = TeachingSession.objects.select_for_update().select_related("booking").get(pk=session.pk)
    if session.status != TeachingSession.Status.IN_PROGRESS:
        raise ValidationError("Cette séance n'est pas en cours.")
    if session.failed_code_attempts >= MAX_CODE_ATTEMPTS:
        raise PermissionDenied("Trop de codes erronés : contactez l'assistance.")
    if code != session.confirmation_code:
        # Sauvegardé hors de l'exception : la transaction ne doit pas annuler le compteur.
        TeachingSession.objects.filter(pk=session.pk).update(failed_code_attempts=session.failed_code_attempts + 1)
        return None
    session.status, session.ended_at = TeachingSession.Status.COMPLETED, timezone.now()
    session.save(update_fields=["status", "ended_at", "updated_at"])
    notify(session.booking.parent.user, "session.completed", "Séance terminée",
           "Le rapport pédagogique sera disponible prochainement.", session_id=str(session.id))
    _maybe_complete(session.booking)
    return session


def _maybe_complete(booking):
    open_states = [TeachingSession.Status.SCHEDULED, TeachingSession.Status.IN_PROGRESS]
    if booking.status == Booking.Status.CONFIRMED and not booking.sessions.filter(status__in=open_states).exists():
        booking.status = Booking.Status.COMPLETED
        booking.save(update_fields=["status", "updated_at"])


def create_report(session, data):
    if session.status != TeachingSession.Status.COMPLETED:
        raise ValidationError("Le rapport se rédige une fois la séance terminée.")
    if SessionReport.objects.filter(session=session).exists():
        raise ValidationError("Un rapport existe déjà pour cette séance.")
    report = SessionReport.objects.create(session=session, **data)
    notify(session.booking.parent.user, "session.report", "Rapport de séance disponible",
           report.chapters_covered, session_id=str(session.id))
    return report


@transaction.atomic
def create_review(booking, parent, data):
    if booking.status != Booking.Status.COMPLETED:
        raise ValidationError("Vous pourrez évaluer l'enseignant une fois la réservation terminée.")
    if TeacherReview.objects.filter(booking=booking).exists():
        raise ValidationError("Vous avez déjà évalué cette réservation.")
    scores = [data[k] for k in ("punctuality", "pedagogy", "communication", "professionalism")]
    review = TeacherReview.objects.create(
        booking=booking, teacher=booking.teacher, parent=parent, overall=Decimal(sum(scores)) / 4, **data
    )
    agg = TeacherReview.objects.filter(teacher=booking.teacher).aggregate(avg=Avg("overall"), n=Count("id"))
    booking.teacher.rating_avg, booking.teacher.rating_count = round(agg["avg"], 2), agg["n"]
    booking.teacher.save(update_fields=["rating_avg", "rating_count"])
    return review
