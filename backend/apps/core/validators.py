from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.files.storage import FileSystemStorage


def validate_upload(f):
    ext = f.name.rsplit(".", 1)[-1].lower() if "." in f.name else ""
    if ext not in settings.ALLOWED_UPLOAD_EXTENSIONS:
        raise ValidationError("Format non autorisé (PDF, JPG ou PNG uniquement).")
    if f.size > settings.MAX_UPLOAD_SIZE:
        raise ValidationError("Fichier trop volumineux (5 Mo maximum).")


def private_storage():
    return FileSystemStorage(location=settings.PRIVATE_MEDIA_ROOT, base_url=None)
