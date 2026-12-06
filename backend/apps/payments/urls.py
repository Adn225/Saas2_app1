from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("payments", views.PaymentViewSet, basename="payment")
urlpatterns = [
    path("payments/webhooks/<str:provider>/", views.WebhookView.as_view()),
    path("teacher/earnings/", views.EarningsView.as_view()),
    path("teacher/payouts/", views.PayoutListCreate.as_view()),
] + router.urls
