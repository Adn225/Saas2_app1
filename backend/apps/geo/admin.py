from django.contrib import admin

from .models import City, Commune, Country

admin.site.register([Country, City, Commune])
