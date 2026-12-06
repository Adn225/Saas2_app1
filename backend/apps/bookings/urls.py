from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("bookings", views.BookingViewSet, basename="booking")
router.register("sessions", views.SessionViewSet, basename="session")
urlpatterns = [path("teachers/<uuid:pk>/reviews/", views.TeacherReviewList.as_view())] + router.urls
