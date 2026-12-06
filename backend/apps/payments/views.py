from django.conf import settings
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import PHONE_RE
from apps.bookings.models import Booking
from apps.core.permissions import IsTeacher
from apps.teachers.views import get_teacher_profile

from . import services
from .models import Payment, Payout
from .providers import PROVIDERS, get_provider


class PaymentSerializer(serializers.ModelSerializer):
    invoice_number = serializers.CharField(source="invoice.number", read_only=True, default=None)
    method_label = serializers.CharField(source="get_method_display", read_only=True)
    subject = serializers.CharField(source="booking.subject.name", read_only=True)

    class Meta:
        model = Payment
        fields = ["id", "booking", "subject", "amount", "currency", "method", "method_label", "status",
                  "checkout_url", "is_test", "paid_at", "invoice_number", "created_at"]


class PaymentCreateSerializer(serializers.Serializer):
    booking = serializers.UUIDField()
    method = serializers.ChoiceField(choices=Payment.Method.choices)


class PaymentViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = PaymentSerializer
    queryset = Payment.objects.none()

    def get_queryset(self):
        return Payment.objects.filter(payer=self.request.user).select_related("booking__subject", "invoice")

    @extend_schema(request=PaymentCreateSerializer, responses={201: PaymentSerializer},
                   parameters=[OpenApiParameter("Idempotency-Key", str, OpenApiParameter.HEADER, required=True)])
    def create(self, request):
        key = request.headers.get("Idempotency-Key", "").strip()
        if not 8 <= len(key) <= 80:
            raise ValidationError({"Idempotency-Key": "En-tête obligatoire (8 à 80 caractères)."})
        s = PaymentCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        booking = Booking.objects.filter(pk=s.validated_data["booking"], parent__user=request.user).first()
        if booking is None:
            raise NotFound("Réservation introuvable.")
        payment, created = services.initiate_payment(booking, request.user, s.validated_data["method"], key)
        return Response(PaymentSerializer(payment).data,
                        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    @extend_schema(request=None, responses=PaymentSerializer)
    @action(detail=True, methods=["post"], url_path="sandbox-complete")
    def sandbox_complete(self, request, pk=None):
        """DÉVELOPPEMENT UNIQUEMENT : simule la notification signée du prestataire sandbox."""
        payment = self.get_object()
        if not settings.PAYMENTS_SANDBOX_ENABLED or payment.provider != "sandbox":
            raise NotFound()
        provider = get_provider("sandbox")
        outcome = "failed" if request.data.get("outcome") == "failed" else "succeeded"
        body, headers = provider.build_event(payment, outcome)
        event = provider.parse_webhook(body, headers)
        services.handle_event("sandbox", event, {"simulated": True, "event_id": event.event_id})
        return Response(PaymentSerializer(self.get_queryset().get(pk=payment.pk)).data)


class WebhookView(APIView):
    """Notification serveur-à-serveur du prestataire. Authentifiée par signature, jamais par session."""

    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(request=dict, responses={200: dict})
    def post(self, request, provider):
        if provider not in PROVIDERS:
            raise NotFound()
        event = get_provider(provider).parse_webhook(request.body, request.headers)
        if event is None:
            return Response({"detail": "Signature invalide."}, status=status.HTTP_400_BAD_REQUEST)
        result = services.handle_event(provider, event, request.data if isinstance(request.data, dict) else {})
        return Response({"result": result})


class EarningsView(APIView):
    permission_classes = [IsTeacher]

    @extend_schema(responses=dict)
    def get(self, request):
        return Response(services.teacher_earnings(get_teacher_profile(request.user)))


class PayoutSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payout
        fields = ["id", "amount", "currency", "operator", "phone", "status", "note", "processed_at", "created_at"]
        read_only_fields = ["currency", "status", "note", "processed_at"]

    def validate_phone(self, value):
        if not PHONE_RE.match(value):
            raise serializers.ValidationError("Numéro au format international attendu (ex. +2250700000000).")
        return value


class PayoutListCreate(generics.ListCreateAPIView):
    permission_classes = [IsTeacher]
    serializer_class = PayoutSerializer
    queryset = Payout.objects.none()

    def get_queryset(self):
        return Payout.objects.filter(teacher__user=self.request.user)

    def perform_create(self, serializer):
        d = serializer.validated_data
        serializer.instance = services.request_payout(
            get_teacher_profile(self.request.user), d["amount"], d["operator"], d["phone"])
