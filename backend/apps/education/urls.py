from django.urls import path

from . import views

urlpatterns = [
    path("levels/", views.LevelList.as_view()),
    path("subjects/", views.SubjectList.as_view()),
]
