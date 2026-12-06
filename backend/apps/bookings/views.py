from django.db.models import Q
from drf_spectacular.utils import extend_schema
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.families.views import get_parent_profile

from . import services
from .models import Booking, TeacherReview, TeachingSession
from .serializers import (
    BookingCreateSerializer,
    BookingSerializer,
    EndSessionSerializer,
    PublicReviewSerializer,
    ReasonSerializer,
    ReportSerializer,
    ReviewSerializer,
    SessionSerializer,
)


def _is_teacher_of(booking, user):
    return booking.teacher.user_id == user.id


def _is_parent_of(booking, user):
    return booking.parent.user_id == user.id


class BookingViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin,
                     viewsets.GenericViewSet):
    """Un utilisateur ne voit que les réservations où il est parent ou enseignant."""

    serializer_class = BookingSerializer
    queryset = Booking.objects.none()
    filterset_fields = ["status"]

    def get_queryset(self):
        u = self.request.user
        qs = Booking.objects.filter(Q(parent__user=u) | Q(teacher__user=u))
        role = self.request.query_params.get("as")
        if role == "parent":
            qs = qs.filter(parent__user=u)
        elif role == "teacher":
            qs = qs.filter(teacher__user=u)
        return qs.select_related("parent__user", "teacher__user", "student__level", "subject").prefetch_related(
            "sessions__report", "payments", "review")

    @extend_schema(request=BookingCreateSerializer, responses={201: BookingSerializer})
    def create(self, request):
        if not request.user.has_role("parent"):
            raise PermissionDenied("Seul un parent peut réserver un cours.")
        s = BookingCreateSerializer(data=request.data, context={"request": request})
        s.is_valid(raise_exception=True)
        d = s.validated_data
        booking = services.create_booking(
            get_parent_profile(request.user), teacher=d["teacher"], student=d["student"], subject=d["subject"],
            kind=d["kind"], mode=d["mode"], note=d["note"],
            slots=[(x["starts_at"], x["duration_minutes"]) for x in d["sessions"]],
        )
        return Response(self._data(booking), status=status.HTTP_201_CREATED)

    def _data(self, booking):
        return BookingSerializer(self.get_queryset().get(pk=booking.pk), context={"request": self.request}).data

    def _reason(self, request):
        s = ReasonSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        return s.validated_data["reason"]

    @extend_schema(request=None, responses=BookingSerializer)
    @action(detail=True, methods=["post"])
    def accept(self, request, pk=None):
        booking = self.get_object()
        if not _is_teacher_of(booking, request.user):
            raise PermissionDenied()
        return Response(self._data(services.accept_booking(booking, request.user)))

    @extend_schema(request=ReasonSerializer, responses=BookingSerializer)
    @action(detail=True, methods=["post"])
    def decline(self, request, pk=None):
        booking = self.get_object()
        if not _is_teacher_of(booking, request.user):
            raise PermissionDenied()
        return Response(self._data(services.decline_booking(booking, request.user, self._reason(request))))

    @extend_schema(request=ReasonSerializer, responses=BookingSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        booking = self.get_object()
        return Response(self._data(services.cancel_booking(booking, request.user, self._reason(request))))

    @extend_schema(request=ReviewSerializer, responses={201: ReviewSerializer})
    @action(detail=True, methods=["post"])
    def review(self, request, pk=None):
        booking = self.get_object()
        if not _is_parent_of(booking, request.user):
            raise PermissionDenied()
        s = ReviewSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        review = services.create_review(booking, booking.parent, s.validated_data)
        return Response(ReviewSerializer(review).data, status=status.HTTP_201_CREATED)


class SessionViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = SessionSerializer
    queryset = TeachingSession.objects.none()
    filterset_fields = ["status", "booking"]

    def get_queryset(self):
        u = self.request.user
        qs = TeachingSession.objects.filter(Q(booking__parent__user=u) | Q(booking__teacher__user=u))
        if self.request.query_params.get("upcoming") == "1":
            qs = qs.filter(status__in=["scheduled", "in_progress"], booking__status__in=Booking.ACTIVE)
        return qs.select_related("booking__parent", "booking__teacher__user", "booking__subject",
                                 "booking__student", "report")

    def _teacher_session(self):
        session = self.get_object()
        if not _is_teacher_of(session.booking, self.request.user):
            raise PermissionDenied()
        return session

    def _data(self, session):
        return self.get_serializer(self.get_queryset().get(pk=session.pk)).data

    @extend_schema(request=None, responses=SessionSerializer)
    @action(detail=True, methods=["post"])
    def start(self, request, pk=None):
        return Response(self._data(services.start_session(self._teacher_session(), request.user)))

    @extend_schema(request=EndSessionSerializer, responses=SessionSerializer)
    @action(detail=True, methods=["post"])
    def end(self, request, pk=None):
        session = self._teacher_session()
        s = EndSessionSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        done = services.end_session(session, request.user, s.validated_data["code"])
        if done is None:
            return Response({"code": ["Code de confirmation incorrect."]}, status=status.HTTP_400_BAD_REQUEST)
        return Response(self._data(done))

    @extend_schema(request=ReportSerializer, responses={201: ReportSerializer})
    @action(detail=True, methods=["post"])
    def report(self, request, pk=None):
        session = self._teacher_session()
        s = ReportSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        report = services.create_report(session, s.validated_data)
        return Response(ReportSerializer(report).data, status=status.HTTP_201_CREATED)


class TeacherReviewList(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = PublicReviewSerializer
    queryset = TeacherReview.objects.none()

    def get_queryset(self):
        return TeacherReview.objects.filter(teacher_id=self.kwargs["pk"], teacher__is_published=True)
