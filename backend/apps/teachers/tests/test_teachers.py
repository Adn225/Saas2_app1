from apps.teachers.models import TeacherProfile
from conftest import client_for, make_teacher, make_user, upload

SEARCH = "/api/v1/teachers/"


def ids(r):
    return [t["id"] for t in r.data["results"]]


def test_search_filters_and_hides_unpublished(anon, ref):
    a = make_teacher(ref, rate=3000, name="A")
    b = make_teacher(ref, commune=ref.yopougon, rate=6000, verified=False, name="B", teaches_online=True)
    hidden = make_teacher(ref, name="C")
    TeacherProfile.objects.filter(pk=hidden.pk).update(is_published=False)
    assert set(ids(anon.get(SEARCH))) == {str(a.id), str(b.id)}
    assert ids(anon.get(SEARCH))[0] == str(a.id)  # profil vérifié en premier
    assert ids(anon.get(SEARCH, {"max_rate": 4000})) == [str(a.id)]
    assert ids(anon.get(SEARCH, {"commune": ref.yopougon.id})) == [str(b.id)]
    assert ids(anon.get(SEARCH, {"verified": "true"})) == [str(a.id)]
    assert ids(anon.get(SEARCH, {"mode": "online"})) == [str(b.id)]
    assert ids(anon.get(SEARCH, {"subject": ref.anglais.id})) == []
    assert ids(anon.get(SEARCH, {"weekday": 2, "level": ref.troisieme.id, "subject": ref.maths.id})) != []
    assert anon.get(f"{SEARCH}{hidden.id}/").status_code == 404


def test_distance_search(anon, ref):
    near = make_teacher(ref, name="Near")
    far = make_teacher(ref, commune=ref.yopougon, name="Far")
    p = {"lat": 5.36, "lng": -3.97, "ordering": "distance"}
    r = anon.get(SEARCH, p)
    assert ids(r) == [str(near.id), str(far.id)]
    assert r.data["results"][0]["distance_km"] < 1 < r.data["results"][1]["distance_km"]
    assert ids(anon.get(SEARCH, {**p, "radius_km": 5})) == [str(near.id)]
    assert anon.get(SEARCH, {"lat": "abc", "lng": 1}).status_code == 400


def test_public_profile_never_exposes_contact_details(anon, teacher):
    teacher.user.phone = "+2250700000009"
    teacher.user.save()
    body = anon.get(f"{SEARCH}{teacher.id}/").content.decode()
    assert teacher.user.email not in body and "0700000009" not in body
    assert "verification_documents" not in body


def test_suspended_teacher_disappears_from_search(anon, teacher):
    teacher.user.status = "suspended"
    teacher.user.save()
    assert ids(anon.get(SEARCH)) == []


def test_profile_published_only_when_complete(ref):
    user = make_user("teacher", name="")
    c = client_for(user)
    r = c.get("/api/v1/teacher/profile/")
    assert r.data["is_published"] is False and "tarif horaire" in r.data["missing_for_publication"]
    r = c.patch("/api/v1/teacher/profile/", {
        "full_name": "Koffi", "bio": "Enseignant", "hourly_rate": 4000, "subjects": [ref.maths.id],
        "levels": [ref.troisieme.id], "commune": ref.cocody.id}, format="json")
    assert r.status_code == 200 and r.data["is_published"] is True and r.data["missing_for_publication"] == []
    # un enseignant ne peut pas s'attribuer le badge
    r = c.patch("/api/v1/teacher/profile/", {"verification_status": "verified"}, format="json")
    assert r.data["verification_status"] == "unverified"
    assert c.patch("/api/v1/teacher/profile/", {"hourly_rate": 100}, format="json").status_code == 400


def test_teacher_endpoints_require_teacher_role(ref):
    c = client_for(make_user("parent"))
    assert c.get("/api/v1/teacher/profile/").status_code == 403


def test_verification_submission_requires_documents(ref):
    user = make_user("teacher")
    c = client_for(user)
    submit = "/api/v1/teacher/profile/submit-verification/"
    docs = "/api/v1/teacher/verification-documents/"
    assert c.post(submit).status_code == 400
    assert c.post(docs, {"document_type": "identity", "file": upload("virus.exe")}).status_code == 400
    assert c.post(docs, {"document_type": "identity", "file": upload("cni.pdf")}).status_code == 201
    assert c.post(submit).status_code == 400
    assert c.post(docs, {"document_type": "diploma", "file": upload("licence.png")}).status_code == 201
    r = c.post(submit)
    assert r.status_code == 200 and r.data["verification_status"] == "pending"
    assert c.post(submit).status_code == 400


def test_availability_validation_and_isolation(ref, teacher):
    c = client_for(teacher.user)
    url = "/api/v1/teacher/availabilities/"
    assert c.post(url, {"weekday": 1, "start_time": "18:00", "end_time": "16:00"}).status_code == 400
    assert c.post(url, {"weekday": 9, "start_time": "10:00", "end_time": "12:00"}).status_code == 400
    mine = c.post(url, {"weekday": 1, "start_time": "16:00", "end_time": "18:00"}).data["id"]
    other = client_for(make_user("teacher"))
    assert other.delete(f"{url}{mine}/").status_code == 404
