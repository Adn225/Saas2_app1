from django.db.models import Q
from django.utils.dateparse import parse_datetime
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from apps.core.services import audit
from apps.families.views import get_parent_profile
from apps.teachers.models import TeacherProfile

from . import services
from .models import Conversation, Message, SafetyReport


class MessageThrottle(UserRateThrottle):
    scope = "messages"


class MessageSerializer(serializers.ModelSerializer):
    mine = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = ["id", "body", "mine", "created_at"]

    def get_mine(self, obj) -> bool:
        return obj.sender_id == self.context["request"].user.id


class MessageCreateSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=2000, trim_whitespace=True)


class ConversationSerializer(serializers.ModelSerializer):
    my_role = serializers.SerializerMethodField()
    other_name = serializers.SerializerMethodField()
    teacher_id = serializers.UUIDField(read_only=True)
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()
    contacts_unlocked = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = ["id", "my_role", "other_name", "teacher_id", "last_message", "last_message_at", "unread_count",
                  "contacts_unlocked", "created_at"]

    def get_my_role(self, obj) -> str:
        return obj.side_of(self.context["request"].user)

    def get_other_name(self, obj) -> str:
        other = obj.teacher if self.get_my_role(obj) == "parent" else obj.parent
        return other.user.full_name or "Utilisateur EduLink"

    def get_last_message(self, obj) -> str | None:
        last = obj.messages.order_by("-created_at").first()
        return last.body[:120] if last else None

    def get_unread_count(self, obj) -> int:
        return services.unread_count(obj, self.get_my_role(obj))

    def get_contacts_unlocked(self, obj) -> bool:
        return services.contacts_unlocked(obj)


class ConversationCreateSerializer(serializers.Serializer):
    teacher = serializers.PrimaryKeyRelatedField(
        queryset=TeacherProfile.objects.filter(is_published=True, user__status="active"))


class SafetyReportCreateSerializer(serializers.Serializer):
    reason = serializers.ChoiceField(choices=SafetyReport.Reason.choices)
    details = serializers.CharField(required=False, allow_blank=True, max_length=2000, default="")
    message = serializers.UUIDField(required=False, allow_null=True, default=None)


class ConversationViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Messagerie parent ↔ enseignant. Seuls les deux participants accèdent au fil (404 pour tout autre)."""

    serializer_class = ConversationSerializer
    queryset = Conversation.objects.none()

    def get_queryset(self):
        u = self.request.user
        qs = Conversation.objects.filter(Q(parent__user=u) | Q(teacher__user=u))
        role = self.request.query_params.get("as")
        if role == "parent":
            qs = qs.filter(parent__user=u)
        elif role == "teacher":
            # l'enseignant ne voit un fil qu'une fois le premier message du parent envoyé
            qs = qs.filter(teacher__user=u, last_message_at__isnull=False)
        return qs.select_related("parent__user", "teacher__user")

    @extend_schema(request=ConversationCreateSerializer, responses={200: ConversationSerializer})
    def create(self, request):
        """Ouvre (ou retrouve) le fil avec un enseignant. Réservé aux parents."""
        if not request.user.has_role("parent"):
            raise PermissionDenied("Seul un parent peut contacter un enseignant.")
        s = ConversationCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        teacher = s.validated_data["teacher"]
        if teacher.user_id == request.user.id:
            raise ValidationError("Vous ne pouvez pas vous écrire à vous-même.")
        conv, _ = Conversation.objects.get_or_create(parent=get_parent_profile(request.user), teacher=teacher)
        return Response(self.get_serializer(conv).data)

    @extend_schema(
        methods=["get"], responses=MessageSerializer(many=True),
        parameters=[OpenApiParameter("after", str, description="Date ISO : ne renvoie que les messages plus récents")])
    @extend_schema(methods=["post"], request=MessageCreateSerializer, responses={201: MessageSerializer})
    @action(detail=True, methods=["get", "post"], throttle_classes=[MessageThrottle])
    def messages(self, request, pk=None):
        conv = self.get_object()
        if request.method == "POST":
            s = MessageCreateSerializer(data=request.data)
            s.is_valid(raise_exception=True)
            message = services.send_message(conv, request.user, s.validated_data["body"])
            return Response(MessageSerializer(message, context={"request": request}).data,
                            status=status.HTTP_201_CREATED)
        qs = conv.messages.all()
        after = request.query_params.get("after")
        if after:
            parsed = parse_datetime(after)
            if parsed is None:
                raise ValidationError({"after": "Date ISO 8601 attendue."})
            qs = qs.filter(created_at__gt=parsed)
            return Response({"results": MessageSerializer(qs[:200], many=True, context={"request": request}).data})
        # sans « after » : les plus récents en dernier, paginés depuis la fin
        page = self.paginate_queryset(qs.order_by("-created_at"))
        data = MessageSerializer(reversed(page), many=True, context={"request": request}).data
        return self.get_paginated_response(data)

    @extend_schema(request=None, responses={204: None})
    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        services.mark_read(self.get_object(), request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(request=SafetyReportCreateSerializer, responses={201: dict})
    @action(detail=True, methods=["post"])
    def report(self, request, pk=None):
        conv = self.get_object()
        s = SafetyReportCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        message = conv.messages.filter(pk=d["message"]).first() if d["message"] else None
        report = SafetyReport.objects.create(reporter=request.user, conversation=conv, message=message,
                                             reason=d["reason"], details=d["details"])
        audit("safety.report", actor=request.user, target=report, request=request, reason=d["reason"])
        return Response({"detail": "Signalement transmis à notre équipe. Il reste confidentiel."},
                        status=status.HTTP_201_CREATED)
