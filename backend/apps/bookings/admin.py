from django.contrib import admin

from .models import Booking, SessionReport, TeacherReview, TeachingSession

admin.site.register([Booking, TeachingSession, SessionReport, TeacherReview])
