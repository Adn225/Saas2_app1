from django.db.models import ProtectedError
from rest_framework import generics, serializers, viewsets

from apps.accounts.models import Consent
from apps.accounts.views import TERMS_VERSION
from apps.core.permissions import IsParent
from apps.core.services import client_ip

from .models import ParentProfile, StudentProfile


class ParentProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = ParentProfile
        fields = ["id", "commune", "address"]


class StudentSerializer(serializers.ModelSerializer):
    level_name = serializers.CharField(source="level.name", read_only=True, default=None)
    parental_consent = serializers.BooleanField(write_only=True, required=False)

    class Meta:
        model = StudentProfile
        fields = ["id", "first_name", "last_name", "birth_date", "level", "level_name", "school_name",
                  "objectives", "weak_subjects", "parental_consent", "created_at"]

    def validate(self, attrs):
        if self.instance is None and not attrs.pop("parental_consent", False):
            raise serializers.ValidationError(
                {"parental_consent": "Le consentement du parent ou tuteur légal est requis pour ajouter un enfant."}
            )
        attrs.pop("parental_consent", None)
        return attrs


def get_parent_profile(user):
    return ParentProfile.objects.get_or_create(user=user)[0]


class ParentProfileView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsParent]
    serializer_class = ParentProfileSerializer

    def get_object(self):
        return get_parent_profile(self.request.user)


class ChildViewSet(viewsets.ModelViewSet):
    permission_classes = [IsParent]
    serializer_class = StudentSerializer
    queryset = StudentProfile.objects.none()
    pagination_class = None

    def get_queryset(self):
        return StudentProfile.objects.filter(parent__user=self.request.user).select_related("level")

    def perform_create(self, serializer):
        child = serializer.save(parent=get_parent_profile(self.request.user))
        Consent.objects.create(
            user=self.request.user, kind=Consent.Kind.PARENTAL, version=TERMS_VERSION, student=child,
            ip_address=client_ip(self.request),
        )

    def perform_destroy(self, instance):
        try:
            instance.delete()
        except ProtectedError:
            raise serializers.ValidationError(
                "Cet enfant est lié à des réservations : son profil ne peut pas être supprimé.") from None
