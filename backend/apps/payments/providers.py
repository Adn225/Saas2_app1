"""Couche d'abstraction des prestataires de paiement.

Le reste de l'application ne connaît que cette interface. Pour brancher un agrégateur agréé
(Wave, Orange Money, MTN, Moov, cartes), créer une sous-classe utilisant son API officielle et
l'enregistrer dans PROVIDERS. Aucune donnée de carte ne transite par EduLink : le parent est
redirigé vers la page de paiement du prestataire (checkout_url).
"""
import hashlib
import hmac
import json
import uuid
from dataclasses import dataclass

from django.conf import settings
from rest_framework.exceptions import APIException


class PaymentUnavailable(APIException):
    status_code = 503
    default_detail = "Le paiement en ligne n'est pas encore configuré sur cet environnement."


@dataclass
class ProviderEvent:
    event_id: str
    reference: str
    status: str  # "succeeded" | "failed"
    amount: int
    currency: str


def sign(body: bytes) -> str:
    return hmac.new(settings.PAYMENT_WEBHOOK_SECRET.encode(), body, hashlib.sha256).hexdigest()


class PaymentProvider:
    name = ""
    is_test = False

    def initiate(self, payment) -> tuple[str, str]:
        """Crée la transaction chez le prestataire. Retourne (référence, url de paiement)."""
        raise NotImplementedError

    def parse_webhook(self, body: bytes, headers) -> ProviderEvent | None:
        """Authentifie puis décode une notification. Retourne None si la signature est invalide."""
        raise NotImplementedError


class SandboxProvider(PaymentProvider):
    """Prestataire fictif pour le développement et les tests. Refusé hors DEBUG par settings."""

    name = "sandbox"
    is_test = True

    def initiate(self, payment):
        return f"sbx_{uuid.uuid4().hex}", ""

    def parse_webhook(self, body, headers):
        if not settings.PAYMENT_WEBHOOK_SECRET:
            return None
        if not hmac.compare_digest(sign(body), headers.get("X-Signature", "")):
            return None
        try:
            d = json.loads(body)
            return ProviderEvent(str(d["event_id"]), str(d["reference"]), str(d["status"]), int(d["amount"]),
                                 str(d["currency"]))
        except (ValueError, KeyError, TypeError):
            return None

    def build_event(self, payment, status="succeeded"):
        body = json.dumps({"event_id": f"evt_{uuid.uuid4().hex}", "reference": payment.provider_reference,
                           "status": status, "amount": payment.amount, "currency": payment.currency}).encode()
        return body, {"X-Signature": sign(body)}


PROVIDERS = {"sandbox": SandboxProvider}


def get_provider(name=None) -> PaymentProvider:
    name = name or settings.PAYMENT_PROVIDER
    if name == "sandbox" and not settings.PAYMENTS_SANDBOX_ENABLED:
        raise PaymentUnavailable()
    cls = PROVIDERS.get(name)
    if cls is None:
        raise PaymentUnavailable()
    return cls()
