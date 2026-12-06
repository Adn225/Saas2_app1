from django.db import models


class Country(models.Model):
    code = models.CharField(max_length=2, primary_key=True)  # ISO 3166-1 alpha-2
    name = models.CharField(max_length=80)
    currency = models.CharField(max_length=3, default="XOF")
    phone_prefix = models.CharField(max_length=6)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "countries"

    def __str__(self):
        return self.name


class City(models.Model):
    country = models.ForeignKey(Country, on_delete=models.PROTECT, related_name="cities")
    name = models.CharField(max_length=80)

    class Meta:
        ordering = ["name"]
        unique_together = [("country", "name")]
        verbose_name_plural = "cities"

    def __str__(self):
        return self.name


class Commune(models.Model):
    """Commune / quartier. Les coordonnées sont celles du centre de la zone, jamais d'un domicile."""

    city = models.ForeignKey(City, on_delete=models.PROTECT, related_name="communes")
    name = models.CharField(max_length=80)
    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)

    class Meta:
        ordering = ["name"]
        unique_together = [("city", "name")]

    def __str__(self):
        return f"{self.name} ({self.city.name})"
