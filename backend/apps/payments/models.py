from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.core.models import BaseModel


class Payment(BaseModel):
    class Method(models.TextChoices):
        WAVE = "wave", "Wave"
        ORANGE_MONEY = "orange_money", "Orange Money"
        MTN_MOMO = "mtn_momo", "MTN Mobile Money"
        MOOV_MONEY = "moov_money", "Moov Money"
        CARD = "card", "Carte Visa / Mastercard"

    class Status(models.TextChoices):
        PENDING = "pending", "En attente"
        SUCCEEDED = "succeeded", "Réussi"
        FAILED = "failed", "Échoué"
        REFUNDED = "refunded", "Remboursé"

    booking = models.ForeignKey("bookings.Booking", on_delete=models.PROTECT, related_name="payments")
    payer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="payments")
    amount = models.PositiveIntegerField()
    currency = models.CharField(max_length=3, default="XOF")
    method = models.CharField(max_length=20, choices=Method.choices)
    provider = models.CharField(max_length=30)
    provider_reference = models.CharField(max_length=120, blank=True)
    checkout_url = models.URLField(blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    idempotency_key = models.CharField(max_length=80)
    is_test = models.BooleanField(default=False, help_text="Paiement simulé (sandbox) — jamais en production")
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["payer", "idempotency_key"], name="payment_idempotency"),
            # Protection contre la double transaction : un seul paiement réussi par réservation.
            models.UniqueConstraint(fields=["booking"], condition=Q(status="succeeded"),
                                    name="one_successful_payment_per_booking"),
            models.UniqueConstraint(fields=["provider", "provider_reference"],
                                    condition=~Q(provider_reference=""), name="payment_provider_reference"),
        ]


class Commission(BaseModel):
    payment = models.OneToOneField(Payment, on_delete=models.PROTECT, related_name="commission")
    rate = models.DecimalField(max_digits=4, decimal_places=3)
    amount = models.PositiveIntegerField()


class Invoice(models.Model):
    """Reçu émis au parent. L'identifiant séquentiel garantit une numérotation sans trou applicatif."""

    payment = models.OneToOneField(Payment, on_delete=models.PROTECT, related_name="invoice")
    issued_at = models.DateTimeField(auto_now_add=True)
    amount = models.PositiveIntegerField()
    currency = models.CharField(max_length=3)

    @property
    def number(self):
        return f"EL-{self.issued_at.year}-{self.pk:06d}"


class Refund(BaseModel):
    class Status(models.TextChoices):
        REQUESTED = "requested", "Demandé"
        PROCESSED = "processed", "Effectué"
        REJECTED = "rejected", "Refusé"

    payment = models.ForeignKey(Payment, on_delete=models.PROTECT, related_name="refunds")
    amount = models.PositiveIntegerField()
    reason = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.REQUESTED)
    processed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                     related_name="+")
    processed_at = models.DateTimeField(null=True, blank=True)


class Payout(BaseModel):
    class Status(models.TextChoices):
        REQUESTED = "requested", "Demandé"
        PAID = "paid", "Versé"
        REJECTED = "rejected", "Refusé"

    OPERATORS = [(m.value, m.label) for m in Payment.Method if m != Payment.Method.CARD]

    teacher = models.ForeignKey("teachers.TeacherProfile", on_delete=models.PROTECT, related_name="payouts")
    amount = models.PositiveIntegerField()
    currency = models.CharField(max_length=3, default="XOF")
    operator = models.CharField(max_length=20, choices=OPERATORS)
    phone = models.CharField(max_length=16)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.REQUESTED, db_index=True)
    processed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                     related_name="+")
    processed_at = models.DateTimeField(null=True, blank=True)
    note = models.TextField(blank=True)

    class Meta:
        ordering = ["-created_at"]


class WebhookEvent(BaseModel):
    """Journal des notifications fournisseur ; l'unicité (provider, event_id) rend le traitement idempotent."""

    provider = models.CharField(max_length=30)
    event_id = models.CharField(max_length=120)
    payload = models.JSONField()
    processed = models.BooleanField(default=False)

    class Meta:
        unique_together = [("provider", "event_id")]
