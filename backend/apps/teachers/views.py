from django.db.models import Case, IntegerField, Value, When
from django.http import FileResponse
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, mixins, status, viewsets
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import IsTeacher
from apps.core.services import audit

from .models import TeacherAvailability, TeacherProfile, TeacherQualification, TeacherVerification
from .search import TeacherFilter, with_distance
from .serializers import (
    AvailabilitySerializer,
    QualificationSerializer,
    TeacherDetailSerializer,
    TeacherOwnSerializer,
    TeacherPublicSerializer,
    VerificationDocumentSerializer,
)

ORDERINGS = {
    "rating": ["-rating_avg", "-rating_count"],
    "price": ["hourly_rate"],
    "-price": ["-hourly_rate"],
    "experience": ["-years_experience"],
}


def public_teachers():
    return (
        TeacherProfile.objects.filter(is_published=True, user__status="active")
        .select_related("user", "commune__city")
        .prefetch_related("subjects", "levels")
    )


def _float(params, name, lo, hi):
    raw = params.get(name)
    if raw in (None, ""):
        return None
    try:
        value = float(raw)
    except ValueError:
        raise ValidationError({name: "Valeur numérique attendue."}) from None
    if not lo <= value <= hi:
        raise ValidationError({name: "Valeur hors limites."})
    return value


@extend_schema(parameters=[
    OpenApiParameter("lat", float), OpenApiParameter("lng", float), OpenApiParameter("radius_km", float),
    OpenApiParameter("ordering", str, enum=[*ORDERINGS, "distance"]),
])
class TeacherSearchView(generics.ListAPIView):
    """Recherche publique : profils publiés uniquement, vérifiés en premier."""

    permission_classes = [AllowAny]
    serializer_class = TeacherPublicSerializer
    filterset_class = TeacherFilter

    def get_queryset(self):
        qs = public_teachers()
        p = self.request.query_params
        lat, lng = _float(p, "lat", -90, 90), _float(p, "lng", -180, 180)
        radius = _float(p, "radius_km", 0.1, 500)
        ordering = p.get("ordering", "")
        has_point = lat is not None and lng is not None
        if has_point:
            qs = with_distance(qs.filter(commune__latitude__isnull=False), lat, lng)
            if radius:
                qs = qs.filter(distance_km__lte=radius)
        if ordering == "distance" and has_point:
            return qs.order_by("distance_km", "id")
        qs = qs.annotate(_verified=Case(When(verification_status="verified", then=Value(0)), default=Value(1),
                                        output_field=IntegerField()))
        return qs.order_by("_verified", *ORDERINGS.get(ordering, ORDERINGS["rating"]), "id")


class TeacherDetailView(generics.RetrieveAPIView):
    permission_classes = [AllowAny]
    serializer_class = TeacherDetailSerializer

    def get_queryset(self):
        return public_teachers().prefetch_related("qualifications", "availabilities", "service_communes")


def get_teacher_profile(user):
    return TeacherProfile.objects.get_or_create(user=user)[0]


class OwnProfileView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsTeacher]
    serializer_class = TeacherOwnSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_object(self):
        return get_teacher_profile(self.request.user)


class _OwnedViewSet(viewsets.ModelViewSet):
    permission_classes = [IsTeacher]
    pagination_class = None

    def get_queryset(self):
        return self.model.objects.filter(teacher__user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(teacher=get_teacher_profile(self.request.user))


class QualificationViewSet(_OwnedViewSet):
    model = TeacherQualification
    queryset = TeacherQualification.objects.none()
    serializer_class = QualificationSerializer


class AvailabilityViewSet(_OwnedViewSet):
    model = TeacherAvailability
    queryset = TeacherAvailability.objects.none()
    serializer_class = AvailabilitySerializer


class VerificationDocumentViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsTeacher]
    pagination_class = None
    serializer_class = VerificationDocumentSerializer
    queryset = TeacherVerification.objects.none()
    parser_classes = [MultiPartParser, FormParser]

    def get_queryset(self):
        return TeacherVerification.objects.filter(teacher__user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(teacher=get_teacher_profile(self.request.user))


class VerificationDocumentDownload(APIView):
    """Téléchargement d'un justificatif : réservé à son propriétaire et aux agents de vérification."""

    @extend_schema(responses={(200, "application/octet-stream"): bytes})
    def get(self, request, pk):
        doc = generics.get_object_or_404(TeacherVerification.objects.select_related("teacher"), pk=pk)
        is_ops = request.user.has_role("ops_admin", "super_admin")
        if doc.teacher.user_id != request.user.id and not is_ops:
            raise NotFound()
        if is_ops:
            audit("teacher.document_viewed", actor=request.user, target=doc, request=request)
        return FileResponse(doc.file.open("rb"), as_attachment=True, filename=doc.file.name.rsplit("/", 1)[-1])


class SubmitVerificationView(APIView):
    """Soumet le dossier : exige une pièce d'identité et au moins un diplôme."""

    permission_classes = [IsTeacher]

    @extend_schema(request=None, responses=TeacherOwnSerializer)
    def post(self, request):
        profile = get_teacher_profile(request.user)
        if profile.verification_status in ("pending", "verified"):
            raise ValidationError("Votre dossier est déjà en cours de traitement ou validé.")
        types = set(profile.verification_documents.exclude(status="rejected").values_list("document_type", flat=True))
        if not {"identity", "diploma"} <= types:
            raise ValidationError("Ajoutez une pièce d'identité et au moins un diplôme avant de soumettre.")
        profile.verification_status = TeacherProfile.Verification.PENDING
        profile.save(update_fields=["verification_status"])
        audit("teacher.verification_submitted", actor=request.user, target=profile, request=request)
        return Response(TeacherOwnSerializer(profile, context={"request": request}).data, status=status.HTTP_200_OK)
