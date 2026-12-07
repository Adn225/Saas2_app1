import re

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.bookings.models import Booking
from apps.core.services import notify

from .models import Conversation, Message

# Coordonnées directes : e-mail, ou suite d'au moins 8 chiffres (séparateurs tolérés).
CONTACT_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+|(?:\+?\d[\s.\-/]*){8,}")
CONTACT_MESSAGE = (
    "Pour votre sécurité, l'échange de numéros de téléphone ou d'adresses e-mail n'est possible "
    "qu'après la confirmation (paiement) d'une réservation avec cet enseignant."
)


def contacts_unlocked(conversation):
    return Booking.objects.filter(
        parent=conversation.parent_id, teacher=conversation.teacher_id,
        status__in=[Booking.Status.CONFIRMED, Booking.Status.COMPLETED],
    ).exists()


def unread_count(conversation, side):
    last_read = getattr(conversation, f"{side}_last_read_at")
    return conversation.messages.filter(created_at__gt=last_read).exclude(
        sender_id=getattr(conversation, side).user_id).count()


@transaction.atomic
def send_message(conversation, sender, body):
    side = conversation.side_of(sender)
    other_side = "teacher" if side == "parent" else "parent"
    recipient = getattr(conversation, other_side).user
    if not recipient.is_active:
        raise ValidationError("Ce correspondant n'est plus disponible sur la plateforme.")
    if side == "teacher" and not conversation.messages.exists():
        raise ValidationError("Seul le parent peut ouvrir la conversation.")
    if CONTACT_RE.search(body) and not contacts_unlocked(conversation):
        raise ValidationError({"body": [CONTACT_MESSAGE]})
    had_unread = unread_count(conversation, other_side) > 0
    message = Message.objects.create(conversation=conversation, sender=sender, body=body)
    conversation.last_message_at = message.created_at
    setattr(conversation, f"{side}_last_read_at", message.created_at)
    conversation.save(update_fields=["last_message_at", f"{side}_last_read_at", "updated_at"])
    if not had_unread:  # une seule notification par salve de messages non lus
        notify(recipient, "message.new", f"Nouveau message de {sender.full_name or 'votre correspondant'}",
               conversation_id=str(conversation.id), as_role=other_side)
    return message


def mark_read(conversation, user):
    side = conversation.side_of(user)
    Conversation.objects.filter(pk=conversation.pk).update(**{f"{side}_last_read_at": timezone.now()})
