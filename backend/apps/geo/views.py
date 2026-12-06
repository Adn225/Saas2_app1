from rest_framework import generics, serializers
from rest_framework.permissions import AllowAny

from .models import City, Commune, Country


class CountrySerializer(serializers.ModelSerializer):
    class Meta:
        model = Country
        fields = ["code", "name", "currency", "phone_prefix"]


class CitySerializer(serializers.ModelSerializer):
    class Meta:
        model = City
        fields = ["id", "name", "country"]


class CommuneSerializer(serializers.ModelSerializer):
    city_name = serializers.CharField(source="city.name", read_only=True)

    class Meta:
        model = Commune
        fields = ["id", "name", "city", "city_name", "latitude", "longitude"]


class _PublicList(generics.ListAPIView):
    permission_classes = [AllowAny]
    pagination_class = None


class CountryList(_PublicList):
    serializer_class = CountrySerializer
    queryset = Country.objects.filter(is_active=True)


class CityList(_PublicList):
    serializer_class = CitySerializer
    queryset = City.objects.filter(country__is_active=True)
    filterset_fields = ["country"]


class CommuneList(_PublicList):
    serializer_class = CommuneSerializer
    queryset = Commune.objects.select_related("city")
    filterset_fields = ["city", "city__country"]
