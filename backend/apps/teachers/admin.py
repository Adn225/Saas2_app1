from django.contrib import admin

from .models import TeacherProfile, TeacherVerification

admin.site.register([TeacherProfile, TeacherVerification])
