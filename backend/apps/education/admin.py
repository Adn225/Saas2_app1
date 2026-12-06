from django.contrib import admin

from .models import EducationLevel, EducationSystem, Subject

admin.site.register([EducationSystem, EducationLevel, Subject])
