from django.contrib import admin

from .models import Consent, User, UserRole


class RoleInline(admin.TabularInline):
    model = UserRole
    extra = 0


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ["full_name", "email", "phone", "status", "created_at"]
    list_filter = ["status", "roles__role"]
    search_fields = ["full_name", "email", "phone"]
    exclude = ["password"]
    inlines = [RoleInline]


admin.site.register(Consent)
