import secrets

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import F, Q

from apps.core.models import BaseModel


def confirmation_code():
    return f"{secrets.randbelow(10**6):06d}"


class Booking(BaseModel):
    class Kind(models.TextChoices):
        TRIAL = "trial", "Cours d'essai"
        SINGLE = "single", "Cours ponctuel"
        PACKAGE = "package", "Plusieurs séances"

    class Mode(models.TextChoices):
        HOME = "home", "À domicile"
        ONLINE = "online", "En ligne"

    class Status(models.TextChoices):
        PENDING = "pending", "En attente de l'enseignant"
        ACCEPTED = "accepted", "Acceptée — en attente de paiement"
        CONFIRMED = "confirmed", "Confirmée (payée)"
        COMPLETED = "completed", "Terminée"
        DECLINED = "declined", "Refusée"
        CANCELLED = "cancelled", "Annulée"

    ACTIVE = (Status.ACCEPTED, Status.CONFIRMED)

    parent = models.ForeignKey("families.ParentProfile", on_delete=models.PROTECT, related_name="bookings")
    student = models.ForeignKey("families.StudentProfile", on_delete=models.PROTECT, related_name="bookings")
    teacher = models.ForeignKey("teachers.TeacherProfile", on_delete=models.PROTECT, related_name="bookings")
    subject = models.ForeignKey("education.Subject", on_delete=models.PROTECT)
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.SINGLE)
    mode = models.CharField(max_length=10, choices=Mode.choices, default=Mode.HOME)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    # Instantanés au moment de la demande : une modification ultérieure du tarif n'affecte pas la réservation.
    hourly_rate = models.PositiveIntegerField()
    total_amount = models.PositiveIntegerField()
    currency = models.CharField(max_length=3, default="XOF")
    commission_rate = models.DecimalField(max_digits=4, decimal_places=3)
    note = models.TextField(blank=True)
    status_reason = models.TextField(blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["teacher", "status"]), models.Index(fields=["parent", "status"])]


class TeachingSession(BaseModel):
    class Status(models.TextChoices):
        SCHEDULED = "scheduled", "Planifiée"
        IN_PROGRESS = "in_progress", "En cours"
        COMPLETED = "completed", "Réalisée"
        CANCELLED = "cancelled", "Annulée"

    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name="sessions")
    starts_at = models.DateTimeField(db_index=True)
    ends_at = models.DateTimeField()
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.SCHEDULED)
    started_at = models.DateTimeField(null=True, blank=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    # Code connu du parent seul : l'enseignant le saisit en fin de cours, ce qui vaut validation parentale.
    confirmation_code = models.CharField(max_length=6, default=confirmation_code)
    failed_code_attempts = models.PositiveSmallIntegerField(default=0)
    # Prix figé à la réservation : un changement d'horaire ne modifie ni la facture ni les gains.
    price = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["starts_at"]
        constraints = [models.CheckConstraint(condition=Q(ends_at__gt=F("starts_at")), name="session_end_after_start")]

    @property
    def duration_minutes(self):
        return int((self.ends_at - self.starts_at).total_seconds() // 60)


class SessionReport(BaseModel):
    session = models.OneToOneField(TeachingSession, on_delete=models.CASCADE, related_name="report")
    chapters_covered = models.CharField(max_length=255)
    summary = models.TextField()
    homework = models.TextField(blank=True)
    student_engagement = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])


_score = dict(validators=[MinValueValidator(1), MaxValueValidator(5)])


class TeacherReview(BaseModel):
    booking = models.OneToOneField(Booking, on_delete=models.CASCADE, related_name="review")
    teacher = models.ForeignKey("teachers.TeacherProfile", on_delete=models.CASCADE, related_name="reviews")
    parent = models.ForeignKey("families.ParentProfile", on_delete=models.CASCADE, related_name="reviews")
    punctuality = models.PositiveSmallIntegerField(**_score)
    pedagogy = models.PositiveSmallIntegerField(**_score)
    communication = models.PositiveSmallIntegerField(**_score)
    professionalism = models.PositiveSmallIntegerField(**_score)
    overall = models.DecimalField(max_digits=3, decimal_places=2)
    comment = models.TextField(blank=True)

    class Meta:
        ordering = ["-created_at"]
