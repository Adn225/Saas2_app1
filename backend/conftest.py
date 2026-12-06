import io
from datetime import time, timedelta

import pytest
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User, UserRole
from apps.education.models import EducationLevel, EducationSystem, Subject
from apps.families.models import ParentProfile, StudentProfile
from apps.geo.models import City, Commune, Country
from apps.teachers.models import TeacherAvailability, TeacherProfile


@pytest.fixture(autouse=True)
def _env(db, settings, tmp_path):
    cache.clear()  # remet à zéro les compteurs de limitation de débit
    settings.MEDIA_ROOT = tmp_path / 'media'
    settings.PRIVATE_MEDIA_ROOT = tmp_path / 'private'
    settings.PAYMENT_PROVIDER = "sandbox"
    settings.PAYMENTS_SANDBOX_ENABLED = True
    settings.PAYMENT_WEBHOOK_SECRET = "test-secret"
    settings.OTP_DEBUG_RETURN_CODE = True


@pytest.fixture
def ref(db):
    ci = Country.objects.create(code="CI", name="Côte d'Ivoire", phone_prefix="+225")
    abj = City.objects.create(country=ci, name="Abidjan")
    system = EducationSystem.objects.create(country=ci, name="CI")

    class Ref:
        country = ci
        cocody = Commune.objects.create(city=abj, name="Cocody", latitude=5.3602, longitude=-3.9674)
        yopougon = Commune.objects.create(city=abj, name="Yopougon", latitude=5.3411, longitude=-4.0747)
        troisieme = EducationLevel.objects.create(system=system, cycle="middle", name="3e", order=1)
        maths = Subject.objects.create(name="Mathématiques", slug="maths")
        anglais = Subject.objects.create(name="Anglais", slug="anglais")

    return Ref


_n = 0


def make_user(*roles, **kw):
    global _n
    _n += 1
    user = User.objects.create_user(email=kw.pop("email", f"u{_n}@test.example"), full_name=kw.pop("name", f"U{_n}"))
    for r in roles:
        UserRole.objects.create(user=user, role=r)
    return user


def client_for(user=None):
    c = APIClient()
    if user:
        c.force_authenticate(user)
    return c


@pytest.fixture
def anon():
    return APIClient()


def make_teacher(ref, commune=None, rate=4000, verified=True, **kw):
    user = make_user("teacher", name=kw.pop("name", "Prof Test"))
    t = TeacherProfile.objects.create(
        user=user, bio="Bio", hourly_rate=rate, commune=commune or ref.cocody, is_published=True,
        verification_status="verified" if verified else "unverified", **kw)
    t.subjects.set([ref.maths])
    t.levels.set([ref.troisieme])
    TeacherAvailability.objects.create(teacher=t, weekday=2, start_time=time(15), end_time=time(18))
    return t


@pytest.fixture
def teacher(ref):
    return make_teacher(ref)


def make_parent(ref, address="12 rue Privée"):
    user = make_user("parent")
    parent = ParentProfile.objects.create(user=user, commune=ref.cocody, address=address)
    child = StudentProfile.objects.create(parent=parent, first_name="Awa", level=ref.troisieme)
    return parent, child


@pytest.fixture
def family(ref):
    return make_parent(ref)


def slot(days=3, minutes=90):
    start = (timezone.now() + timedelta(days=days)).replace(microsecond=0)
    return {"starts_at": start.isoformat(), "duration_minutes": minutes}


def booking_payload(teacher, child, ref, **over):
    data = {"teacher": str(teacher.id), "student": str(child.id), "subject": ref.maths.id, "kind": "single",
            "mode": "home", "sessions": [slot()]}
    data.update(over)
    return data


def upload(name="doc.pdf", content=b"%PDF-1.4 test"):
    return SimpleUploadedFile(name, io.BytesIO(content).read())
