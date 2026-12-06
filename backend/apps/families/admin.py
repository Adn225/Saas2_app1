from django.contrib import admin

from .models import ParentProfile, StudentProfile

admin.site.register([ParentProfile, StudentProfile])
