from apps.core.models import AuditLog
from apps.teachers.models import TeacherProfile, TeacherVerification
from conftest import client_for, make_teacher, make_user, upload

BO = "/api/v1/backoffice/"


def test_backoffice_is_closed_to_regular_users(ref):
    for role in ("parent", "teacher"):
        c = client_for(make_user(role))
        for path in ("kpis/", "verifications/", "users/", "payouts/", "audit-logs/"):
            assert c.get(BO + path).status_code == 403
    ops = client_for(make_user("ops_admin"))
    assert ops.get(BO + "kpis/").status_code == 200
    assert ops.get(BO + "audit-logs/").status_code == 403  # super-administrateur uniquement


def test_verification_decision_grants_badge_and_is_audited(ref):
    teacher = make_teacher(ref, verified=False)
    TeacherProfile.objects.filter(pk=teacher.pk).update(verification_status="pending")
    TeacherVerification.objects.create(teacher=teacher, document_type="identity", file=upload())
    ops_user = make_user("ops_admin")
    ops = client_for(ops_user)
    queue = ops.get(BO + "verifications/").data
    assert queue["count"] == 1 and len(queue["results"][0]["documents"]) == 1
    # justificatif : aucun lien public, téléchargement réservé au propriétaire et aux agents
    doc = queue["results"][0]["documents"][0]
    assert "file" not in doc
    assert client_for().get(doc["download_url"]).status_code == 401
    assert client_for(make_user("parent")).get(doc["download_url"]).status_code == 404
    assert client_for(make_teacher(ref, name="Autre").user).get(doc["download_url"]).status_code == 404
    assert client_for(teacher.user).get(doc["download_url"]).status_code == 200
    assert b"".join(ops.get(doc["download_url"]).streaming_content).startswith(b"%PDF")
    assert AuditLog.objects.filter(action="teacher.document_viewed", actor=ops_user).exists()
    url = f"{BO}verifications/{teacher.id}/decision/"
    assert ops.post(url, {"decision": "reject"}).status_code == 400  # motif obligatoire
    assert client_for(teacher.user).post(url, {"decision": "approve"}).status_code == 403
    r = ops.post(url, {"decision": "approve"})
    assert r.status_code == 200 and r.data["verification_status"] == "verified"
    assert TeacherVerification.objects.get().status == "approved"
    assert AuditLog.objects.filter(action="teacher.verification_approved", actor=ops_user).exists()
    assert ops.post(url, {"decision": "approve"}).status_code == 400


def test_user_suspension_rules(ref):
    ops_user, admin_user, target = make_user("ops_admin"), make_user("super_admin"), make_user("parent")
    ops = client_for(ops_user)
    assert ops.post(f"{BO}users/{target.id}/status/", {"status": "suspended"}).data["status"] == "suspended"
    assert ops.post(f"{BO}users/{ops_user.id}/status/", {"status": "suspended"}).status_code == 400
    assert ops.post(f"{BO}users/{admin_user.id}/status/", {"status": "suspended"}).status_code == 400
    assert ops.get(BO + "users/", {"q": target.email}).data["count"] == 1
    assert client_for(admin_user).get(BO + "audit-logs/").data["count"] >= 1
