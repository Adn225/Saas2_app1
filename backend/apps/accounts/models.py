import hashlib
import hmac
import re
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.core.models import BaseModel

PHONE_RE = re.compile(r"^\+[1-9]\d{7,14}$")


def normalize_identifier(value):
    """Retourne (type, valeur normalisée) pour un e-mail ou un numéro E.164."""
    value = (value or "").strip()
    if "@" in value:
        return "email", value.lower()
    phone = re.sub(r"[\s\-.()]", "", value)
    if PHONE_RE.match(phone):
        return "phone", phone
    return None, value


class UserManager(BaseUserManager):
    def create_user(self, email=None, phone=None, password=None, **extra):
        if not email and not phone:
            raise ValueError("Un e-mail ou un numéro de téléphone est requis.")
        user = self.model(email=self.normalize_email(email).lower() if email else None, phone=phone or None, **extra)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password, **extra):
        extra.update(is_staff=True, is_superuser=True)
        user = self.create_user(email=email, password=password, **extra)
        UserRole.objects.get_or_create(user=user, role=UserRole.Role.SUPER_ADMIN)
        return user


class User(BaseModel, AbstractBaseUser, PermissionsMixin):
    class Status(models.TextChoices):
        ACTIVE = "active", "Actif"
        SUSPENDED = "suspended", "Suspendu"
        DEACTIVATED = "deactivated", "Désactivé"

    email = models.EmailField(unique=True, null=True, blank=True)
    phone = models.CharField(max_length=16, unique=True, null=True, blank=True)
    full_name = models.CharField(max_length=120, blank=True)
    country = models.ForeignKey("geo.Country", null=True, blank=True, on_delete=models.SET_NULL)
    city = models.ForeignKey("geo.City", null=True, blank=True, on_delete=models.SET_NULL)
    commune = models.ForeignKey("geo.Commune", null=True, blank=True, on_delete=models.SET_NULL)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.ACTIVE)
    is_staff = models.BooleanField(default=False)

    objects = UserManager()
    USERNAME_FIELD = "email"

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=Q(email__isnull=False) | Q(phone__isnull=False), name="user_has_email_or_phone"
            )
        ]

    def __str__(self):
        return self.full_name or self.email or self.phone

    @property
    def is_active(self):
        return self.status == self.Status.ACTIVE

    @property
    def role_names(self):
        if not hasattr(self, "_role_names"):
            self._role_names = set(self.roles.values_list("role", flat=True))
        return self._role_names

    def has_role(self, *roles):
        return bool(self.role_names.intersection(roles))


class UserRole(models.Model):
    class Role(models.TextChoices):
        PARENT = "parent", "Parent / tuteur"
        STUDENT = "student", "Élève"
        TEACHER = "teacher", "Enseignant / répétiteur"
        SCHOOL_ADMIN = "school_admin", "Établissement"
        OPS_ADMIN = "ops_admin", "Agent opérationnel"
        SUPER_ADMIN = "super_admin", "Super-administrateur"

    SELF_ASSIGNABLE = {Role.PARENT, Role.TEACHER}

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="roles")
    role = models.CharField(max_length=20, choices=Role.choices)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("user", "role")]


class OTPCode(BaseModel):
    identifier = models.CharField(max_length=254, db_index=True)
    code_hash = models.CharField(max_length=64)
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    consumed_at = models.DateTimeField(null=True, blank=True)

    @staticmethod
    def hash_code(identifier, code):
        return hmac.new(settings.SECRET_KEY.encode(), f"{identifier}:{code}".encode(), hashlib.sha256).hexdigest()

    @classmethod
    def issue(cls, identifier):
        code = f"{secrets.randbelow(10**6):06d}"
        cls.objects.filter(identifier=identifier, consumed_at__isnull=True).update(consumed_at=timezone.now())
        cls.objects.create(
            identifier=identifier,
            code_hash=cls.hash_code(identifier, code),
            expires_at=timezone.now() + timedelta(seconds=settings.OTP_TTL_SECONDS),
        )
        return code

    @classmethod
    def verify(cls, identifier, code, consume=True):
        otp = cls.objects.filter(identifier=identifier, consumed_at__isnull=True).order_by("-created_at").first()
        if not otp or otp.expires_at < timezone.now() or otp.attempts >= settings.OTP_MAX_ATTEMPTS:
            return False
        if not hmac.compare_digest(otp.code_hash, cls.hash_code(identifier, code)):
            otp.attempts += 1
            otp.save(update_fields=["attempts"])
            return False
        if consume:
            otp.consumed_at = timezone.now()
            otp.save(update_fields=["consumed_at"])
        return True


class Consent(BaseModel):
    class Kind(models.TextChoices):
        TERMS = "terms", "Conditions d'utilisation"
        PRIVACY = "privacy", "Politique de confidentialité"
        PARENTAL = "parental", "Consentement parental"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="consents")
    kind = models.CharField(max_length=12, choices=Kind.choices)
    version = models.CharField(max_length=20)
    student = models.ForeignKey("families.StudentProfile", null=True, blank=True, on_delete=models.CASCADE)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
