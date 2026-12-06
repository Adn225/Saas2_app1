import django_filters as filters
from django.db.models import F, FloatField, Q, Value
from django.db.models.functions import ACos, Cos, Greatest, Least, Radians, Sin

from .models import TeacherProfile

EARTH_RADIUS_KM = 6371.0


def with_distance(qs, lat, lng):
    """Distance (formule de l'haversine sphérique) entre un point et le centre de la commune de l'enseignant."""
    cos_angle = (
        Cos(Radians(Value(lat))) * Cos(Radians(F("commune__latitude")))
        * Cos(Radians(F("commune__longitude")) - Radians(Value(lng)))
        + Sin(Radians(Value(lat))) * Sin(Radians(F("commune__latitude")))
    )
    clamped = Least(Greatest(cos_angle, Value(-1.0)), Value(1.0))
    return qs.annotate(distance_km=Value(EARTH_RADIUS_KM) * ACos(clamped, output_field=FloatField()))


class TeacherFilter(filters.FilterSet):
    subject = filters.NumberFilter(field_name="subjects", distinct=True)
    level = filters.NumberFilter(field_name="levels", distinct=True)
    country = filters.CharFilter(field_name="commune__city__country")
    city = filters.NumberFilter(field_name="commune__city")
    commune = filters.NumberFilter(method="filter_commune")
    max_rate = filters.NumberFilter(field_name="hourly_rate", lookup_expr="lte")
    min_experience = filters.NumberFilter(field_name="years_experience", lookup_expr="gte")
    min_rating = filters.NumberFilter(field_name="rating_avg", lookup_expr="gte")
    mode = filters.ChoiceFilter(choices=[("home", "home"), ("online", "online")], method="filter_mode")
    verified = filters.BooleanFilter(method="filter_verified")
    language = filters.CharFilter(method="filter_language")
    weekday = filters.NumberFilter(field_name="availabilities__weekday", distinct=True)
    q = filters.CharFilter(method="filter_q")

    class Meta:
        model = TeacherProfile
        fields = []

    def filter_commune(self, qs, name, value):
        return qs.filter(Q(commune=value) | Q(service_communes=value)).distinct()

    def filter_mode(self, qs, name, value):
        return qs.filter(**{"teaches_at_home" if value == "home" else "teaches_online": True})

    def filter_verified(self, qs, name, value):
        cond = {"verification_status": TeacherProfile.Verification.VERIFIED}
        return qs.filter(**cond) if value else qs.exclude(**cond)

    def filter_language(self, qs, name, value):
        return qs.filter(languages__contains=[value])

    def filter_q(self, qs, name, value):
        return qs.filter(
            Q(user__full_name__icontains=value) | Q(headline__icontains=value) | Q(bio__icontains=value)
        )
