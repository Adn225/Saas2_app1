from django.urls import path

from . import views

urlpatterns = [
    path("kpis/", views.KPIView.as_view()),
    path("verifications/", views.VerificationQueue.as_view()),
    path("verifications/<uuid:pk>/decision/", views.VerificationDecision.as_view()),
    path("users/", views.UserList.as_view()),
    path("users/<uuid:pk>/status/", views.UserStatusView.as_view()),
    path("payouts/", views.PayoutQueue.as_view()),
    path("payouts/<uuid:pk>/decision/", views.PayoutDecision.as_view()),
    path("safety-reports/", views.SafetyReportQueue.as_view()),
    path("safety-reports/<uuid:pk>/decision/", views.SafetyReportDecision.as_view()),
    path("audit-logs/", views.AuditLogList.as_view()),
]
