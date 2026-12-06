from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("parent/children", views.ChildViewSet, basename="child")
urlpatterns = [path("parent/profile/", views.ParentProfileView.as_view())] + router.urls
