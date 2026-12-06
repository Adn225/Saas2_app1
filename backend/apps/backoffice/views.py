from datetime import timedelta

from django.db import transaction
from django.db.models import Avg, Count, Q, Sum
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import generics, serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User, UserRole
from apps.accounts.serializers import UserSerializer
from apps.bookings.models import Booking, TeacherReview
from apps.core.models import AuditLog
from apps.core.permissions import IsOps, IsSuperAdmin
from apps.core.services import audit, notify
from apps.payments.models import Commission, Payment, Payout, Refund
from apps.teachers.models import TeacherProfile, TeacherVerification
from apps.teachers.serializers import QualificationSerializer, VerificationDocumentSerializer


class KPIView(APIView):
    permission_classes = [IsOps]

    @extend_schema(responses=dict)
    def get(self, request):
        since = timezone.now() - timedelta(days=30)
        paid = Payment.objects.filter(status=Payment.Status.SUCCEEDED, is_test=False)
        test_paid = Payment.objects.filter(status=Payment.Status.SUCCEEDED, is_test=True)
        bookings = Booking.objects.aggregate(
            total=Count("id"), pending=Count("id", filter=Q(status="pending")),
            confirmed=Count("id", filter=Q(status__in=["confirmed", "completed"])))
        return Response({
            "users_total": User.objects.count(),
            "users_new_30d": User.objects.filter(created_at__gte=since).count(),
            "users_active_30d": User.objects.filter(last_login__gte=since).count(),
            "users_by_role": dict(UserRole.objects.values_list("role").annotate(n=Count("id"))),
            "teachers_published": TeacherProfile.objects.filter(is_published=True).count(),
            "teachers_verified": TeacherProfile.objects.filter(verification_status="verified").count(),
            "verifications_pending": TeacherProfile.objects.filter(verification_status="pending").count(),
            "bookings": bookings,
            "booking_conversion_rate": (
                round(bookings["confirmed"] / bookings["total"], 3) if bookings["total"] else None),
            "gmv": paid.aggregate(t=Sum("amount"))["t"] or 0,
            "commissions": Commission.objects.filter(payment__in=paid).aggregate(t=Sum("amount"))["t"] or 0,
            "gmv_test": test_paid.aggregate(t=Sum("amount"))["t"] or 0,
            "payouts_pending": Payout.objects.filter(status="requested").count(),
            "refunds_pending": Refund.objects.filter(status="requested").count(),
            "parent_satisfaction": TeacherReview.objects.aggregate(a=Avg("overall"))["a"],
            "currency": "XOF",
        })


class VerificationCaseSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="user.full_name")
    email = serializers.CharField(source="user.email")
    phone = serializers.CharField(source="user.phone")
    documents = VerificationDocumentSerializer(source="verification_documents", many=True)
    qualifications = QualificationSerializer(many=True)

    class Meta:
        model = TeacherProfile
        fields = ["id", "full_name", "email", "phone", "headline", "years_experience", "verification_status",
                  "documents", "qualifications", "updated_at"]


class VerificationQueue(generics.ListAPIView):
    permission_classes = [IsOps]
    serializer_class = VerificationCaseSerializer

    def get_queryset(self):
        status_ = self.request.query_params.get("status", "pending")
        return (TeacherProfile.objects.filter(verification_status=status_).select_related("user")
                .prefetch_related("verification_documents", "qualifications").order_by("updated_at"))


class DecisionSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["approve", "reject"])
    note = serializers.CharField(required=False, allow_blank=True, max_length=1000, default="")


class VerificationDecision(APIView):
    """Le badge « vérifié » n'est attribué que par cette action humaine, journalisée."""

    permission_classes = [IsOps]

    @extend_schema(request=DecisionSerializer, responses=VerificationCaseSerializer)
    @transaction.atomic
    def post(self, request, pk):
        profile = generics.get_object_or_404(TeacherProfile.objects.select_for_update(), pk=pk)
        if profile.verification_status != "pending":
            raise ValidationError("Ce dossier n'est pas en attente de vérification.")
        s = DecisionSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        approve, note = s.validated_data["decision"] == "approve", s.validated_data["note"]
        if not approve and not note:
            raise ValidationError({"note": "Indiquez le motif du refus."})
        profile.verification_status = "verified" if approve else "rejected"
        profile.save(update_fields=["verification_status", "updated_at"])
        profile.verification_documents.filter(status="pending").update(
            status=TeacherVerification.Status.APPROVED if approve else TeacherVerification.Status.REJECTED,
            reviewed_by=request.user, reviewed_at=timezone.now(), review_note=note)
        notify(profile.user, "teacher.verification",
               "Profil vérifié" if approve else "Vérification refusée", note)
        audit("teacher.verification_" + ("approved" if approve else "rejected"), actor=request.user,
              target=profile, request=request, note=note)
        return Response(VerificationCaseSerializer(profile, context={"request": request}).data)


class UserList(generics.ListAPIView):
    permission_classes = [IsOps]
    serializer_class = UserSerializer

    def get_queryset(self):
        qs = User.objects.prefetch_related("roles").order_by("-created_at")
        q = self.request.query_params.get("q")
        role = self.request.query_params.get("role")
        if q:
            qs = qs.filter(Q(full_name__icontains=q) | Q(email__icontains=q) | Q(phone__icontains=q))
        if role:
            qs = qs.filter(roles__role=role)
        return qs


class UserStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=["active", "suspended"])
    reason = serializers.CharField(required=False, allow_blank=True, max_length=1000, default="")


class UserStatusView(APIView):
    permission_classes = [IsOps]

    @extend_schema(request=UserStatusSerializer, responses=UserSerializer)
    def post(self, request, pk):
        user = generics.get_object_or_404(User, pk=pk)
        s = UserStatusSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        if user.pk == request.user.pk:
            raise ValidationError("Vous ne pouvez pas modifier le statut de votre propre compte.")
        if user.has_role("super_admin", "ops_admin") and not request.user.has_role("super_admin"):
            raise ValidationError("Seul un super-administrateur peut suspendre un administrateur.")
        user.status = s.validated_data["status"]
        user.save(update_fields=["status"])
        audit("user.status_change", actor=request.user, target=user, request=request, **s.validated_data)
        return Response(UserSerializer(user).data)


class AdminPayoutSerializer(serializers.ModelSerializer):
    teacher_name = serializers.CharField(source="teacher.user.full_name")

    class Meta:
        model = Payout
        fields = ["id", "teacher_name", "amount", "currency", "operator", "phone", "status", "note",
                  "processed_at", "created_at"]


class PayoutQueue(generics.ListAPIView):
    permission_classes = [IsOps]
    serializer_class = AdminPayoutSerializer
    filterset_fields = ["status"]
    queryset = Payout.objects.select_related("teacher__user")


class PayoutDecisionSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["paid", "rejected"])
    note = serializers.CharField(required=False, allow_blank=True, max_length=1000, default="")


class PayoutDecision(APIView):
    """Enregistre le résultat d'un reversement effectué via le prestataire habilité."""

    permission_classes = [IsOps]

    @extend_schema(request=PayoutDecisionSerializer, responses=AdminPayoutSerializer)
    @transaction.atomic
    def post(self, request, pk):
        payout = generics.get_object_or_404(Payout.objects.select_for_update(), pk=pk)
        if payout.status != Payout.Status.REQUESTED:
            raise ValidationError("Ce retrait a déjà été traité.")
        s = PayoutDecisionSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        payout.status, payout.note = s.validated_data["decision"], s.validated_data["note"]
        payout.processed_by, payout.processed_at = request.user, timezone.now()
        payout.save()
        notify(payout.teacher.user, "payout." + payout.status, "Retrait " + payout.get_status_display().lower(),
               payout.note)
        audit("payout." + payout.status, actor=request.user, target=payout, request=request, amount=payout.amount)
        return Response(AdminPayoutSerializer(payout).data)


class AuditLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.__str__", default=None)

    class Meta:
        model = AuditLog
        fields = ["id", "action", "actor_name", "target_type", "target_id", "metadata", "created_at"]


class AuditLogList(generics.ListAPIView):
    permission_classes = [IsSuperAdmin]
    serializer_class = AuditLogSerializer
    filterset_fields = ["action", "target_type"]
    queryset = AuditLog.objects.select_related("actor")
