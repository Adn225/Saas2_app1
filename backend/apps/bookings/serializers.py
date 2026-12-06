from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

from apps.education.models import Subject
from apps.families.models import StudentProfile
from apps.teachers.models import TeacherProfile

from .models import Booking, SessionReport, TeacherReview, TeachingSession


class ReportSerializer(serializers.ModelSerializer):
    class Meta:
        model = SessionReport
        fields = ["id", "chapters_covered", "summary", "homework", "student_engagement", "created_at"]


class SessionSerializer(serializers.ModelSerializer):
    report = ReportSerializer(read_only=True)
    duration_minutes = serializers.IntegerField(read_only=True)
    confirmation_code = serializers.SerializerMethodField()
    booking_summary = serializers.SerializerMethodField()

    class Meta:
        model = TeachingSession
        read_only_fields = ["price"]
        fields = ["id", "booking", "starts_at", "ends_at", "duration_minutes", "price", "status", "started_at",
                  "ended_at", "confirmation_code", "report", "booking_summary"]

    def get_confirmation_code(self, obj) -> str | None:
        # Visible du parent uniquement, et seulement quand la réservation est payée.
        user = self.context["request"].user
        b = obj.booking
        if b.parent.user_id == user.id and b.status in (Booking.Status.CONFIRMED, Booking.Status.COMPLETED):
            return obj.confirmation_code
        return None

    def get_booking_summary(self, obj) -> dict:
        b = obj.booking
        return {"subject": b.subject.name, "student": b.student.first_name, "teacher": b.teacher.user.full_name,
                "mode": b.mode, "status": b.status}


class ReviewSerializer(serializers.ModelSerializer):
    class Meta:
        model = TeacherReview
        fields = ["id", "punctuality", "pedagogy", "communication", "professionalism", "overall", "comment",
                  "created_at"]
        read_only_fields = ["overall"]


class PublicReviewSerializer(serializers.ModelSerializer):
    class Meta:
        model = TeacherReview
        fields = ["id", "overall", "comment", "created_at"]


class BookingSerializer(serializers.ModelSerializer):
    sessions = SessionSerializer(many=True, read_only=True)
    review = ReviewSerializer(read_only=True)
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    student_name = serializers.CharField(source="student.first_name", read_only=True)
    student_level = serializers.CharField(source="student.level.name", read_only=True, default=None)
    teacher_id = serializers.UUIDField(read_only=True)
    teacher_name = serializers.CharField(source="teacher.user.full_name", read_only=True)
    parent_name = serializers.CharField(source="parent.user.full_name", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    home_address = serializers.SerializerMethodField()
    my_role = serializers.SerializerMethodField()
    payment_status = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = ["id", "kind", "mode", "status", "status_label", "status_reason", "hourly_rate", "total_amount",
                  "currency", "note", "subject", "subject_name", "student", "student_name", "student_level",
                  "teacher_id", "teacher_name", "parent_name", "home_address", "my_role", "payment_status",
                  "sessions", "review", "created_at"]

    def get_my_role(self, obj) -> str:
        return "parent" if obj.parent.user_id == self.context["request"].user.id else "teacher"

    def get_home_address(self, obj) -> str | None:
        # L'adresse du domicile n'est révélée à l'enseignant qu'une fois la réservation payée.
        if obj.mode != Booking.Mode.HOME:
            return None
        if self.get_my_role(obj) == "parent" or obj.status in (Booking.Status.CONFIRMED, Booking.Status.COMPLETED):
            return obj.parent.address
        return None

    def get_payment_status(self, obj) -> str | None:
        statuses = [p.status for p in obj.payments.all()]
        for s in ("refunded", "succeeded", "pending"):
            if s in statuses:
                return s
        return statuses[0] if statuses else None


class SlotSerializer(serializers.Serializer):
    starts_at = serializers.DateTimeField()
    duration_minutes = serializers.IntegerField(min_value=30, max_value=240)

    def validate_starts_at(self, value):
        if value <= timezone.now() + timedelta(hours=2):
            raise serializers.ValidationError("Le créneau doit débuter dans au moins 2 heures.")
        return value


class BookingCreateSerializer(serializers.Serializer):
    teacher = serializers.PrimaryKeyRelatedField(
        queryset=TeacherProfile.objects.filter(is_published=True, user__status="active"))
    student = serializers.PrimaryKeyRelatedField(queryset=StudentProfile.objects.all())
    subject = serializers.PrimaryKeyRelatedField(queryset=Subject.objects.all())
    kind = serializers.ChoiceField(choices=Booking.Kind.choices)
    mode = serializers.ChoiceField(choices=Booking.Mode.choices)
    note = serializers.CharField(required=False, allow_blank=True, max_length=2000, default="")
    sessions = SlotSerializer(many=True, allow_empty=False, max_length=20)

    def validate(self, attrs):
        user = self.context["request"].user
        teacher = attrs["teacher"]
        if attrs["student"].parent.user_id != user.id:
            raise serializers.ValidationError({"student": "Cet enfant n'est pas rattaché à votre compte."})
        if teacher.user_id == user.id:
            raise serializers.ValidationError({"teacher": "Vous ne pouvez pas réserver votre propre profil."})
        if not teacher.subjects.filter(pk=attrs["subject"].pk).exists():
            raise serializers.ValidationError({"subject": "Cet enseignant ne propose pas cette matière."})
        ok = teacher.teaches_at_home if attrs["mode"] == Booking.Mode.HOME else teacher.teaches_online
        if not ok:
            raise serializers.ValidationError({"mode": "Cet enseignant ne propose pas ce mode de cours."})
        n = len(attrs["sessions"])
        if attrs["kind"] != Booking.Kind.PACKAGE and n != 1:
            raise serializers.ValidationError({"sessions": "Un cours ponctuel ou d'essai comporte une seule séance."})
        if attrs["kind"] == Booking.Kind.PACKAGE and n < 2:
            raise serializers.ValidationError({"sessions": "Une formule plusieurs séances en comporte au moins deux."})
        return attrs


class ReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, max_length=1000, default="")


class EndSessionSerializer(serializers.Serializer):
    code = serializers.RegexField(r"^\d{6}$")
