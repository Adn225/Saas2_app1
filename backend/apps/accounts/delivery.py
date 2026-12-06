"""Envoi des codes OTP. Les passerelles SMS réelles se branchent via settings.SMS_BACKEND."""
import logging

from django.conf import settings
from django.core.mail import send_mail
from django.utils.module_loading import import_string

logger = logging.getLogger(__name__)


class ConsoleSMSBackend:
    """Backend de développement : écrit le SMS dans les journaux (aucun envoi réel)."""

    def send(self, phone, text):
        logger.info("[SMS dev] %s <- %s", phone, text)


def send_otp(kind, identifier, code):
    text = f"EduLink Africa : votre code de vérification est {code}. Il expire dans 10 minutes."
    if kind == "email":
        send_mail("Votre code EduLink Africa", text, settings.DEFAULT_FROM_EMAIL, [identifier])
    else:
        import_string(settings.SMS_BACKEND)().send(identifier, text)
