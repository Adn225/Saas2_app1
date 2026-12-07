from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.core.models import BaseModel


class Conversation(BaseModel):
    """Fil unique entre un parent et un enseignant. Aucun échange direct avec un élève mineur."""

    parent = models.ForeignKey("families.ParentProfile", on_delete=models.CASCADE, related_name="conversations")
    teacher = models.ForeignKey("teachers.TeacherProfile", on_delete=models.CASCADE, related_name="conversations")
    last_message_at = models.DateTimeField(null=True, blank=True, db_index=True)
    parent_last_read_at = models.DateTimeField(default=timezone.now)
    teacher_last_read_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-last_message_at"]
        constraints = [models.UniqueConstraint(fields=["parent", "teacher"], name="one_conversation_per_pair")]

    def side_of(self, user):
        if self.parent.user_id == user.id:
            return "parent"
        if self.teacher.user_id == user.id:
            return "teacher"
        return None


class Message(BaseModel):
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    body = models.TextField(max_length=2000)

    class Meta:
        ordering = ["created_at"]
        indexes = [models.Index(fields=["conversation", "created_at"])]


class SafetyReport(BaseModel):
    """Signalement confidentiel d'une conversation : l'autre partie n'en est jamais informée."""

    class Reason(models.TextChoices):
        INAPPROPRIATE = "inappropriate", "Propos déplacés"
        HARASSMENT = "harassment", "Harcèlement ou pression"
        OFF_PLATFORM = "off_platform", "Incitation à payer hors plateforme"
        CHILD_SAFETY = "child_safety", "Inquiétude pour la sécurité d'un enfant"
        OTHER = "other", "Autre"

    class Status(models.TextChoices):
        OPEN = "open", "À traiter"
        RESOLVED = "resolved", "Traité"
        DISMISSED = "dismissed", "Classé sans suite"

    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="safety_reports")
    conversation = models.ForeignKey(Conversation, on_delete=models.PROTECT, related_name="reports")
    message = models.ForeignKey(Message, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reason = models.CharField(max_length=20, choices=Reason.choices)
    details = models.TextField(blank=True, max_length=2000)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.OPEN, db_index=True)
    handled_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name="+")
    handled_at = models.DateTimeField(null=True, blank=True)
    resolution_note = models.TextField(blank=True)

    class Meta:
        ordering = ["-created_at"]
