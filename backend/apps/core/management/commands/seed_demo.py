"""Charge le référentiel (pays, communes, niveaux, matières) et des comptes de DÉMONSTRATION fictifs.

Les comptes de démonstration utilisent le domaine réservé « demo.edulink.test » : ils sont ainsi
toujours distinguables de données réelles. Commande refusée hors DEBUG sauf --reference-only.
"""
from datetime import time

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils.text import slugify

from apps.accounts.models import User, UserRole
from apps.education.models import EducationLevel, EducationSystem, Subject
from apps.families.models import ParentProfile, StudentProfile
from apps.geo.models import City, Commune, Country
from apps.teachers.models import TeacherAvailability, TeacherProfile, TeacherQualification

CITIES = {
    "Abidjan": [("Cocody", 5.3602, -3.9674), ("Yopougon", 5.3411, -4.0747), ("Marcory", 5.3027, -3.9828),
                ("Plateau", 5.3237, -4.0200), ("Abobo", 5.4165, -4.0159), ("Treichville", 5.2932, -4.0085),
                ("Koumassi", 5.2977, -3.9456), ("Adjamé", 5.3536, -4.0236), ("Port-Bouët", 5.2553, -3.9263),
                ("Bingerville", 5.3558, -3.8854)],
    "Bouaké": [("Bouaké centre", 7.6906, -5.0304)],
    "Yamoussoukro": [("Yamoussoukro centre", 6.8206, -5.2767)],
}
LEVELS = [
    ("preschool", ["Petite section", "Moyenne section", "Grande section"]),
    ("primary", ["CP1", "CP2", "CE1", "CE2", "CM1", "CM2"]),
    ("middle", ["6e", "5e", "4e", "3e"]),
    ("high", ["2nde", "1ère", "Terminale"]),
]
EXAMS = {"CM2": "CEPE", "3e": "BEPC", "Terminale": "Baccalauréat"}
SUBJECTS = ["Mathématiques", "Français", "Anglais", "Physique-Chimie", "Sciences de la Vie et de la Terre",
            "Histoire-Géographie", "Philosophie", "Espagnol", "Allemand", "Informatique", "Aide aux devoirs"]
TEACHERS = [
    ("Kouadio Yao (démo)", "Cocody", ["Mathématiques", "Physique-Chimie"], ["3e", "2nde", "1ère", "Terminale"],
     5000, 8, True, True, "Professeur de mathématiques, préparation BEPC et Bac"),
    ("Aminata Koné (démo)", "Yopougon", ["Français", "Aide aux devoirs"], ["CE1", "CE2", "CM1", "CM2"],
     3000, 5, True, False, "Institutrice, accompagnement du primaire et préparation au CEPE"),
    ("Jean-Marc Aka (démo)", "Marcory", ["Anglais"], ["6e", "5e", "4e", "3e", "2nde"],
     4000, 6, True, True, "Enseignant d'anglais, méthode orale et ludique"),
    ("Mariam Traoré (démo)", "Abobo", ["Sciences de la Vie et de la Terre", "Physique-Chimie"], ["4e", "3e", "2nde"],
     3500, 3, False, True, "Étudiante en master de biologie, répétitrice en sciences"),
    ("Serge N'Guessan (démo)", "Cocody", ["Philosophie", "Français"], ["1ère", "Terminale"],
     6000, 12, True, False, "Professeur de lettres et de philosophie au lycée"),
]


class Command(BaseCommand):
    help = "Référentiel Côte d'Ivoire + comptes de démonstration fictifs"

    def add_arguments(self, parser):
        parser.add_argument("--reference-only", action="store_true", help="Sans comptes de démonstration")

    @transaction.atomic
    def handle(self, *args, **opts):
        ci, _ = Country.objects.get_or_create(
            code="CI", defaults={"name": "Côte d'Ivoire", "currency": "XOF", "phone_prefix": "+225"})
        communes = {}
        for city_name, items in CITIES.items():
            city, _ = City.objects.get_or_create(country=ci, name=city_name)
            for name, lat, lng in items:
                communes[name], _ = Commune.objects.get_or_create(
                    city=city, name=name, defaults={"latitude": lat, "longitude": lng})
        system, _ = EducationSystem.objects.get_or_create(country=ci, name="Système éducatif ivoirien")
        levels, order = {}, 0
        for cycle, names in LEVELS:
            for name in names:
                order += 1
                levels[name], _ = EducationLevel.objects.get_or_create(
                    system=system, name=name, defaults={"cycle": cycle, "order": order, "exam": EXAMS.get(name, "")})
        subjects = {n: Subject.objects.get_or_create(name=n, defaults={"slug": slugify(n)})[0] for n in SUBJECTS}
        self.stdout.write(self.style.SUCCESS("Référentiel chargé."))
        if opts["reference_only"]:
            return
        if not settings.DEBUG:
            raise CommandError("Les comptes de démonstration ne se créent qu'en mode DEBUG.")

        def user(email, name, *roles):
            u, _ = User.objects.get_or_create(email=email, defaults={"full_name": name, "country": ci})
            for r in roles:
                UserRole.objects.get_or_create(user=u, role=r)
            return u

        admin = user("admin@demo.edulink.test", "Admin Démo", "super_admin", "ops_admin")
        admin.is_staff = True
        admin.save(update_fields=["is_staff"])
        parent = ParentProfile.objects.get_or_create(
            user=user("parent@demo.edulink.test", "Awa Bamba (démo)", "parent"),
            defaults={"commune": communes["Cocody"], "address": "Adresse fictive, Cocody"})[0]
        for first, level in (("Ismaël", "3e"), ("Fatou", "CM2")):
            StudentProfile.objects.get_or_create(parent=parent, first_name=first,
                                                 defaults={"last_name": "Bamba", "level": levels[level]})
        for i, (name, commune, subs, lvls, rate, exp, verified, online, headline) in enumerate(TEACHERS, 1):
            u = user(f"enseignant{i}@demo.edulink.test", name, "teacher")
            t, created = TeacherProfile.objects.get_or_create(user=u, defaults={
                "headline": headline, "bio": f"{headline}. Profil fictif de démonstration.", "hourly_rate": rate,
                "years_experience": exp, "commune": communes[commune], "teaches_online": online,
                "languages": ["Français"], "is_published": True,
                "verification_status": "verified" if verified else "unverified"})
            if created:
                t.subjects.set([subjects[s] for s in subs])
                t.levels.set([levels[x] for x in lvls])
                t.service_communes.set([communes[commune]])
                TeacherQualification.objects.create(teacher=t, title="Diplôme (démonstration)", year=2015)
                for day in (0, 2, 5):
                    TeacherAvailability.objects.create(teacher=t, weekday=day, start_time=time(15), end_time=time(19))
        self.stdout.write(self.style.SUCCESS(
            "Comptes démo : admin@ / parent@ / enseignant1..5@demo.edulink.test (connexion par code OTP)."))
