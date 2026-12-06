from .models import AuditLog, Notification


def client_ip(request):
    if request is None:
        return None
    return request.META.get("REMOTE_ADDR")


def audit(action, actor=None, target=None, request=None, **metadata):
    return AuditLog.objects.create(
        actor=actor if getattr(actor, "pk", None) else None,
        action=action,
        target_type=target.__class__.__name__ if target is not None else "",
        target_id=str(target.pk) if target is not None else "",
        metadata=metadata,
        ip_address=client_ip(request),
    )


def notify(user, kind, title, body="", **data):
    return Notification.objects.create(user=user, kind=kind, title=title, body=body, data=data)
