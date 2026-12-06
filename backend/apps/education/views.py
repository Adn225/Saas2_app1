from rest_framework import generics, serializers
from rest_framework.permissions import AllowAny

from .models import EducationLevel, Subject


class LevelSerializer(serializers.ModelSerializer):
    cycle_label = serializers.CharField(source="get_cycle_display", read_only=True)

    class Meta:
        model = EducationLevel
        fields = ["id", "name", "cycle", "cycle_label", "order", "exam", "system"]


class SubjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Subject
        fields = ["id", "name", "slug"]


class LevelList(generics.ListAPIView):
    permission_classes = [AllowAny]
    pagination_class = None
    serializer_class = LevelSerializer
    queryset = EducationLevel.objects.filter(system__is_active=True)
    filterset_fields = ["system", "cycle", "system__country"]


class SubjectList(generics.ListAPIView):
    permission_classes = [AllowAny]
    pagination_class = None
    serializer_class = SubjectSerializer
    queryset = Subject.objects.all()
