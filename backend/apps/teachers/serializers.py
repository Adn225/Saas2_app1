from rest_framework import serializers

from apps.core.validators import validate_upload
from apps.education.models import EducationLevel, Subject
from apps.geo.models import Commune

from .models import TeacherAvailability, TeacherProfile, TeacherQualification, TeacherVerification


class QualificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = TeacherQualification
        fields = ["id", "title", "institution", "year"]


class AvailabilitySerializer(serializers.ModelSerializer):
    class Meta:
        model = TeacherAvailability
        fields = ["id", "weekday", "start_time", "end_time"]

    def validate(self, attrs):
        start = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end = attrs.get("end_time", getattr(self.instance, "end_time", None))
        if start and end and end <= start:
            raise serializers.ValidationError({"end_time": "L'heure de fin doit être postérieure à l'heure de début."})
        return attrs


class VerificationDocumentSerializer(serializers.ModelSerializer):
    """Le fichier n'a pas d'URL publique : `download_url` exige un jeton (propriétaire ou agent)."""

    file = serializers.FileField(write_only=True, validators=[validate_upload])
    download_url = serializers.SerializerMethodField()
    filename = serializers.SerializerMethodField()

    class Meta:
        model = TeacherVerification
        fields = ["id", "document_type", "file", "download_url", "filename", "status", "review_note",
                  "reviewed_at", "created_at"]
        read_only_fields = ["status", "review_note", "reviewed_at"]

    def get_download_url(self, obj) -> str:
        return f"/api/v1/verification-documents/{obj.pk}/download/"

    def get_filename(self, obj) -> str:
        return obj.file.name.rsplit("/", 1)[-1]


class _Named(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class TeacherPublicSerializer(serializers.ModelSerializer):
    """Vue publique : ni coordonnées, ni contact direct, ni justificatifs."""

    full_name = serializers.CharField(source="user.full_name")
    subjects = _Named(many=True)
    levels = _Named(many=True)
    commune_name = serializers.CharField(source="commune.name", default=None)
    city_name = serializers.CharField(source="commune.city.name", default=None)
    area = serializers.SerializerMethodField()
    is_verified = serializers.BooleanField()
    distance_km = serializers.SerializerMethodField()

    class Meta:
        model = TeacherProfile
        fields = ["id", "full_name", "photo", "headline", "years_experience", "hourly_rate", "currency",
                  "teaches_at_home", "teaches_online", "languages", "subjects", "levels", "commune_name",
                  "city_name", "area", "is_verified", "rating_avg", "rating_count", "distance_km"]

    def get_area(self, obj) -> dict | None:
        # Centre de la commune (zone approximative), jamais l'adresse de l'enseignant.
        c = obj.commune
        if c and c.latitude is not None:
            return {"latitude": c.latitude, "longitude": c.longitude}
        return None

    def get_distance_km(self, obj) -> float | None:
        d = getattr(obj, "distance_km", None)
        return round(d, 1) if d is not None else None


class TeacherDetailSerializer(TeacherPublicSerializer):
    qualifications = QualificationSerializer(many=True)
    availabilities = AvailabilitySerializer(many=True)
    service_communes = _Named(many=True)

    class Meta(TeacherPublicSerializer.Meta):
        fields = TeacherPublicSerializer.Meta.fields + [
            "bio", "teaching_methods", "qualifications", "availabilities", "service_communes"]


class TeacherOwnSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="user.full_name", max_length=120)
    subjects = serializers.PrimaryKeyRelatedField(many=True, queryset=Subject.objects.all())
    levels = serializers.PrimaryKeyRelatedField(many=True, queryset=EducationLevel.objects.all())
    service_communes = serializers.PrimaryKeyRelatedField(many=True, queryset=Commune.objects.all(), required=False)
    languages = serializers.ListField(child=serializers.CharField(max_length=40), max_length=10, required=False)
    missing_for_publication = serializers.SerializerMethodField()

    class Meta:
        model = TeacherProfile
        fields = ["id", "full_name", "photo", "headline", "bio", "teaching_methods", "years_experience",
                  "hourly_rate", "currency", "teaches_at_home", "teaches_online", "languages", "subjects", "levels",
                  "commune", "service_communes", "verification_status", "is_published", "rating_avg",
                  "rating_count", "missing_for_publication"]
        read_only_fields = ["currency", "verification_status", "is_published", "rating_avg", "rating_count"]

    def get_missing_for_publication(self, obj) -> list[str]:
        return obj.missing_for_publication()

    def validate_hourly_rate(self, value):
        if value and not 500 <= value <= 100000:
            raise serializers.ValidationError("Le tarif horaire doit être compris entre 500 et 100 000.")
        return value

    def validate(self, attrs):
        home = attrs.get("teaches_at_home", getattr(self.instance, "teaches_at_home", True))
        online = attrs.get("teaches_online", getattr(self.instance, "teaches_online", False))
        if not home and not online:
            raise serializers.ValidationError("Choisissez au moins un mode : à domicile ou en ligne.")
        return attrs

    def update(self, instance, validated_data):
        user_data = validated_data.pop("user", None)
        if user_data:
            instance.user.full_name = user_data["full_name"]
            instance.user.save(update_fields=["full_name"])
        instance = super().update(instance, validated_data)
        # Un profil redevenu incomplet est retiré de la recherche.
        published = not instance.missing_for_publication()
        if instance.is_published != published:
            instance.is_published = published
            instance.save(update_fields=["is_published"])
        return instance
