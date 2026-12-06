from django.urls import path

from . import views

urlpatterns = [
    path("countries/", views.CountryList.as_view()),
    path("cities/", views.CityList.as_view()),
    path("communes/", views.CommuneList.as_view()),
]
