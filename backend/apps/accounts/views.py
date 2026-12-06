from django.conf import settings
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.core.services import audit, client_ip

from .delivery import send_otp
from .models import Consent, OTPCode, User, UserRole
from .serializers import AddRoleSerializer, OTPRequestSerializer, OTPVerifySerializer, UserSerializer

TERMS_VERSION = "2026-01"


class OTPRequestView(APIView):
    """Étape 1 : envoie un code à usage unique (connexion et inscription confondues)."""

    permission_classes = [AllowAny]
    throttle_scope = "otp"

    @extend_schema(request=OTPRequestSerializer, responses={200: dict})
    def post(self, request):
        s = OTPRequestSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        identifier = s.validated_data["identifier"]
        last = OTPCode.objects.filter(identifier=identifier).order_by("-created_at").first()
        cooldown = settings.OTP_RESEND_COOLDOWN_SECONDS
        if last and (timezone.now() - last.created_at).total_seconds() < cooldown:
            return Response(
                {"detail": f"Veuillez patienter {cooldown} secondes avant de demander un nouveau code."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        code = OTPCode.issue(identifier)
        send_otp(s.identifier_kind, identifier, code)
        data = {"detail": "Code envoyé.", "expires_in": settings.OTP_TTL_SECONDS}
        if settings.OTP_DEBUG_RETURN_CODE:
            data["debug_code"] = code  # développement uniquement
        return Response(data)


class OTPVerifyView(APIView):
    """Étape 2 : vérifie le code, crée le compte au besoin et délivre les jetons JWT."""

    permission_classes = [AllowAny]
    throttle_scope = "otp"

    @extend_schema(request=OTPVerifySerializer, responses={200: dict})
    def post(self, request):
        s = OTPVerifySerializer(data=request.data)
        s.is_valid(raise_exception=True)
        identifier = s.validated_data["identifier"]
        lookup = {s.identifier_kind: identifier}
        user = User.objects.filter(**lookup).first()
        # Nouveau compte sans acceptation des conditions : le code valide n'est pas consommé, il reste réutilisable.
        needs_terms = user is None and not s.validated_data["accept_terms"]
        if not OTPCode.verify(identifier, s.validated_data["code"], consume=not needs_terms):
            return Response({"detail": "Code invalide ou expiré."}, status=status.HTTP_400_BAD_REQUEST)
        created = False
        if user is None:
            if not s.validated_data["accept_terms"]:
                return Response(
                    {"detail": "Vous devez accepter les conditions d'utilisation pour créer un compte.",
                     "code": "terms_required"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user = User.objects.create_user(**lookup)
            for kind in (Consent.Kind.TERMS, Consent.Kind.PRIVACY):
                Consent.objects.create(user=user, kind=kind, version=TERMS_VERSION, ip_address=client_ip(request))
            created = True
        if not user.is_active:
            return Response({"detail": "Ce compte est suspendu ou désactivé."}, status=status.HTTP_403_FORBIDDEN)
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])
        audit("auth.login", actor=user, target=user, request=request, created=created)
        refresh = RefreshToken.for_user(user)
        return Response(
            {"access": str(refresh.access_token), "refresh": str(refresh), "created": created,
             "user": UserSerializer(user).data}
        )


class LogoutView(APIView):
    @extend_schema(request=dict, responses={204: None})
    def post(self, request):
        try:
            RefreshToken(request.data.get("refresh", "")).blacklist()
        except TokenError:
            pass
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer

    def get_object(self):
        return self.request.user


class AddRoleView(APIView):
    """Un même compte peut cumuler les espaces parent et enseignant."""

    @extend_schema(request=AddRoleSerializer, responses=UserSerializer)
    def post(self, request):
        s = AddRoleSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        UserRole.objects.get_or_create(user=request.user, role=s.validated_data["role"])
        return Response(UserSerializer(request.user).data)


class DeactivateView(APIView):
    @extend_schema(request=None, responses={204: None})
    def post(self, request):
        user = request.user
        user.status = User.Status.DEACTIVATED
        user.save(update_fields=["status"])
        audit("account.deactivate", actor=user, target=user, request=request)
        return Response(status=status.HTTP_204_NO_CONTENT)
