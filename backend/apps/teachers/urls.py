from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("teacher/qualifications", views.QualificationViewSet, basename="qualification")
router.register("teacher/availabilities", views.AvailabilityViewSet, basename="availability")
router.register("teacher/verification-documents", views.VerificationDocumentViewSet, basename="verification-doc")
urlpatterns = [
    path("teachers/", views.TeacherSearchView.as_view()),
    path("teachers/<uuid:pk>/", views.TeacherDetailView.as_view()),
    path("teacher/profile/", views.OwnProfileView.as_view()),
    path("verification-documents/<uuid:pk>/download/", views.VerificationDocumentDownload.as_view()),
    path("teacher/profile/submit-verification/", views.SubmitVerificationView.as_view()),
] + router.urls
