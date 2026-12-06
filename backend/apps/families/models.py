from django.conf import settings
from django.db import models

from apps.core.models import BaseModel


class ParentProfile(BaseModel):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="parent_profile")
    commune = models.ForeignKey("geo.Commune", null=True, blank=True, on_delete=models.SET_NULL)
    # Adresse privée : transmise à l'enseignant uniquement une fois la réservation confirmée (payée).
    address = models.CharField(max_length=255, blank=True)


class StudentProfile(BaseModel):
    """Enfant rattaché à un parent. Le compte utilisateur élève est facultatif (phase 2)."""

    parent = models.ForeignKey(ParentProfile, on_delete=models.CASCADE, related_name="children")
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="student_profile"
    )
    first_name = models.CharField(max_length=60)
    last_name = models.CharField(max_length=60, blank=True)
    birth_date = models.DateField(null=True, blank=True)
    level = models.ForeignKey("education.EducationLevel", null=True, blank=True, on_delete=models.SET_NULL)
    school_name = models.CharField(max_length=120, blank=True)
    objectives = models.TextField(blank=True)
    weak_subjects = models.ManyToManyField("education.Subject", blank=True)

    class Meta:
        ordering = ["first_name"]

    def __str__(self):
        return f"{self.first_name} {self.last_name}".strip()
