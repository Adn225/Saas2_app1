from django.db import models


class EducationSystem(models.Model):
    """Système éducatif d'un pays : ajouter un pays = ajouter des lignes, pas du code."""

    country = models.ForeignKey("geo.Country", on_delete=models.PROTECT, related_name="education_systems")
    name = models.CharField(max_length=120)
    is_active = models.BooleanField(default=True)

    class Meta:
        unique_together = [("country", "name")]

    def __str__(self):
        return self.name


class EducationLevel(models.Model):
    class Cycle(models.TextChoices):
        PRESCHOOL = "preschool", "Préscolaire"
        PRIMARY = "primary", "Primaire"
        MIDDLE = "middle", "Collège"
        HIGH = "high", "Lycée"
        TECHNICAL = "technical", "Enseignement technique"
        HIGHER = "higher", "Enseignement supérieur"

    system = models.ForeignKey(EducationSystem, on_delete=models.CASCADE, related_name="levels")
    cycle = models.CharField(max_length=20, choices=Cycle.choices)
    name = models.CharField(max_length=60)
    order = models.PositiveSmallIntegerField()
    exam = models.CharField(max_length=40, blank=True)  # CEPE, BEPC, Baccalauréat

    class Meta:
        ordering = ["system", "order"]
        unique_together = [("system", "name")]

    def __str__(self):
        return self.name


class Subject(models.Model):
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name
