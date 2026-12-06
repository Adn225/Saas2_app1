from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import F, Q

from apps.core.models import BaseModel
from apps.core.validators import private_storage, validate_upload


class TeacherProfile(BaseModel):
    class Verification(models.TextChoices):
        UNVERIFIED = "unverified", "Non vérifié"
        PENDING = "pending", "En cours de vérification"
        VERIFIED = "verified", "Vérifié"
        REJECTED = "rejected", "Refusé"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="teacher_profile")
    photo = models.ImageField(upload_to="teachers/photos/", null=True, blank=True, validators=[validate_upload])
    headline = models.CharField(max_length=140, blank=True)
    bio = models.TextField(blank=True)
    teaching_methods = models.TextField(blank=True)
    years_experience = models.PositiveSmallIntegerField(default=0, validators=[MaxValueValidator(60)])
    hourly_rate = models.PositiveIntegerField(default=0, help_text="Tarif horaire dans la devise du pays (XOF)")
    currency = models.CharField(max_length=3, default="XOF")
    teaches_at_home = models.BooleanField(default=True)
    teaches_online = models.BooleanField(default=False)
    languages = models.JSONField(default=list, blank=True)
    subjects = models.ManyToManyField("education.Subject", blank=True, related_name="teachers")
    levels = models.ManyToManyField("education.EducationLevel", blank=True, related_name="teachers")
    commune = models.ForeignKey("geo.Commune", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    service_communes = models.ManyToManyField("geo.Commune", blank=True, related_name="teachers")
    verification_status = models.CharField(
        max_length=12, choices=Verification.choices, default=Verification.UNVERIFIED, db_index=True
    )
    is_published = models.BooleanField(default=False, db_index=True)
    rating_avg = models.DecimalField(max_digits=3, decimal_places=2, default=0)
    rating_count = models.PositiveIntegerField(default=0)

    class Meta:
        indexes = [models.Index(fields=["is_published", "verification_status", "hourly_rate"])]

    def __str__(self):
        return str(self.user)

    @property
    def is_verified(self):
        return self.verification_status == self.Verification.VERIFIED

    def missing_for_publication(self):
        missing = []
        if not self.user.full_name:
            missing.append("nom complet")
        if not self.bio:
            missing.append("présentation")
        if not self.hourly_rate:
            missing.append("tarif horaire")
        if not self.pk or not self.subjects.exists():
            missing.append("matières")
        if not self.pk or not self.levels.exists():
            missing.append("niveaux")
        if not self.commune_id:
            missing.append("commune")
        return missing


class TeacherQualification(BaseModel):
    teacher = models.ForeignKey(TeacherProfile, on_delete=models.CASCADE, related_name="qualifications")
    title = models.CharField(max_length=140)
    institution = models.CharField(max_length=140, blank=True)
    year = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        ordering = ["-year"]


class TeacherVerification(BaseModel):
    """Justificatif (identité, diplôme...) examiné par un agent. Jamais exposé publiquement."""

    class DocType(models.TextChoices):
        IDENTITY = "identity", "Pièce d'identité"
        DIPLOMA = "diploma", "Diplôme"
        CRIMINAL_RECORD = "criminal_record", "Casier judiciaire"
        OTHER = "other", "Autre"

    class Status(models.TextChoices):
        PENDING = "pending", "En attente"
        APPROVED = "approved", "Validé"
        REJECTED = "rejected", "Refusé"

    teacher = models.ForeignKey(TeacherProfile, on_delete=models.CASCADE, related_name="verification_documents")
    document_type = models.CharField(max_length=20, choices=DocType.choices)
    file = models.FileField(upload_to="verification/", storage=private_storage, validators=[validate_upload])
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                    related_name="+")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    review_note = models.TextField(blank=True)

    class Meta:
        ordering = ["-created_at"]


class TeacherAvailability(BaseModel):
    teacher = models.ForeignKey(TeacherProfile, on_delete=models.CASCADE, related_name="availabilities")
    weekday = models.PositiveSmallIntegerField(validators=[MinValueValidator(0), MaxValueValidator(6)])  # 0 = lundi
    start_time = models.TimeField()
    end_time = models.TimeField()

    class Meta:
        ordering = ["weekday", "start_time"]
        constraints = [
            models.CheckConstraint(condition=Q(end_time__gt=F("start_time")), name="availability_end_after_start"),
            models.CheckConstraint(condition=Q(weekday__lte=6), name="availability_weekday_range"),
        ]
