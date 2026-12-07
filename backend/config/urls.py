from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

v1 = [
    path("auth/", include("apps.accounts.urls")),
    path("geo/", include("apps.geo.urls")),
    path("education/", include("apps.education.urls")),
    path("", include("apps.core.urls")),
    path("", include("apps.families.urls")),
    path("", include("apps.teachers.urls")),
    path("", include("apps.bookings.urls")),
    path("", include("apps.payments.urls")),
    path("", include("apps.messaging.urls")),
    path("backoffice/", include("apps.backoffice.urls")),
]

urlpatterns = [
    path("healthz", lambda r: JsonResponse({"status": "ok"})),
    path("django-admin/", admin.site.urls),
    path("api/v1/", include(v1)),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
]
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
