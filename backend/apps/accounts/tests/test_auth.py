from datetime import timedelta

from django.utils import timezone

from apps.accounts.models import Consent, OTPCode, User
from conftest import client_for, make_user

REQ, VERIFY = "/api/v1/auth/otp/request/", "/api/v1/auth/otp/verify/"


def test_signup_requires_terms_then_creates_account(anon):
    code = anon.post(REQ, {"identifier": " New@Example.com "}).data["debug_code"]
    r = anon.post(VERIFY, {"identifier": "new@example.com", "code": code})
    assert r.status_code == 400 and r.data["code"] == "terms_required"
    # le code a été consommé : il faut en redemander un (après le délai anti-spam)
    OTPCode.objects.update(created_at=timezone.now() - timedelta(minutes=2))
    code = anon.post(REQ, {"identifier": "new@example.com"}).data["debug_code"]
    r = anon.post(VERIFY, {"identifier": "new@example.com", "code": code, "accept_terms": True})
    assert r.status_code == 200 and r.data["created"] and r.data["access"]
    user = User.objects.get(email="new@example.com")
    assert set(Consent.objects.filter(user=user).values_list("kind", flat=True)) == {"terms", "privacy"}
    assert r.data["user"]["roles"] == []


def test_phone_login_and_code_not_stored_in_clear(anon):
    code = anon.post(REQ, {"identifier": "+225 07 00 00 00 01"}).data["debug_code"]
    assert not OTPCode.objects.filter(code_hash__contains=code).exists()
    r = anon.post(VERIFY, {"identifier": "+2250700000001", "code": code, "accept_terms": True})
    assert r.status_code == 200 and r.data["user"]["phone"] == "+2250700000001"


def test_invalid_identifier_rejected(anon):
    assert anon.post(REQ, {"identifier": "0700000001"}).status_code == 400


def test_debug_code_hidden_when_disabled(anon, settings):
    settings.OTP_DEBUG_RETURN_CODE = False
    assert "debug_code" not in anon.post(REQ, {"identifier": "a@example.com"}).data


def test_resend_cooldown(anon):
    assert anon.post(REQ, {"identifier": "a@example.com"}).status_code == 200
    assert anon.post(REQ, {"identifier": "a@example.com"}).status_code == 429


def test_bruteforce_locks_code(anon, settings):
    code = anon.post(REQ, {"identifier": "a@example.com"}).data["debug_code"]
    wrong = "000000" if code != "000000" else "111111"
    for _ in range(settings.OTP_MAX_ATTEMPTS):
        assert anon.post(VERIFY, {"identifier": "a@example.com", "code": wrong}).status_code == 400
    r = anon.post(VERIFY, {"identifier": "a@example.com", "code": code, "accept_terms": True})
    assert r.status_code == 400


def test_expired_code_rejected(anon):
    code = anon.post(REQ, {"identifier": "a@example.com"}).data["debug_code"]
    OTPCode.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
    assert anon.post(VERIFY, {"identifier": "a@example.com", "code": code, "accept_terms": True}).status_code == 400


def test_otp_endpoint_is_rate_limited(anon):
    codes = [anon.post(REQ, {"identifier": f"x{i}@example.com"}).status_code for i in range(12)]
    assert codes[-1] == 429


def test_suspended_user_cannot_login_nor_use_token(anon):
    user = make_user("parent", email="s@example.com")
    c = client_for()
    code = anon.post(REQ, {"identifier": "s@example.com"}).data["debug_code"]
    tokens = anon.post(VERIFY, {"identifier": "s@example.com", "code": code}).data
    user.status = "suspended"
    user.save()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    assert c.get("/api/v1/auth/me/").status_code == 401
    OTPCode.objects.update(created_at=timezone.now() - timedelta(minutes=2))
    code = anon.post(REQ, {"identifier": "s@example.com"}).data["debug_code"]
    assert anon.post(VERIFY, {"identifier": "s@example.com", "code": code}).status_code == 403


def test_roles_self_assignment_is_limited():
    user = make_user()
    c = client_for(user)
    assert c.post("/api/v1/auth/me/roles/", {"role": "teacher"}).data["roles"] == ["teacher"]
    assert c.post("/api/v1/auth/me/roles/", {"role": "super_admin"}).status_code == 400
    assert c.post("/api/v1/auth/me/roles/", {"role": "ops_admin"}).status_code == 400


def test_me_cannot_change_identity_fields():
    user = make_user()
    c = client_for(user)
    r = c.patch("/api/v1/auth/me/", {"full_name": "Nouveau", "email": "hack@example.com", "status": "active"})
    assert r.status_code == 200
    user.refresh_from_db()
    assert user.full_name == "Nouveau" and user.email != "hack@example.com"


def test_logout_blacklists_refresh(anon):
    code = anon.post(REQ, {"identifier": "l@example.com"}).data["debug_code"]
    t = anon.post(VERIFY, {"identifier": "l@example.com", "code": code, "accept_terms": True}).data
    c = client_for()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {t['access']}")
    assert c.post("/api/v1/auth/logout/", {"refresh": t["refresh"]}).status_code == 204
    assert anon.post("/api/v1/auth/token/refresh/", {"refresh": t["refresh"]}).status_code == 401


def test_anonymous_cannot_access_private_endpoints(anon):
    for url in ["/api/v1/auth/me/", "/api/v1/bookings/", "/api/v1/parent/children/", "/api/v1/backoffice/kpis/"]:
        assert anon.get(url).status_code == 401
