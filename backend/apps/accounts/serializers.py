from rest_framework import serializers

from .models import User, UserRole, normalize_identifier


class IdentifierField(serializers.CharField):
    def to_internal_value(self, data):
        kind, value = normalize_identifier(super().to_internal_value(data))
        if not kind:
            raise serializers.ValidationError(
                "Saisissez une adresse e-mail ou un numéro au format international (ex. +2250700000000)."
            )
        self.parent.identifier_kind = kind
        return value


class OTPRequestSerializer(serializers.Serializer):
    identifier = IdentifierField(max_length=254)


class OTPVerifySerializer(serializers.Serializer):
    identifier = IdentifierField(max_length=254)
    code = serializers.RegexField(r"^\d{6}$")
    accept_terms = serializers.BooleanField(required=False, default=False)


class UserSerializer(serializers.ModelSerializer):
    roles = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "email", "phone", "full_name", "country", "city", "commune", "status", "roles", "created_at"]
        read_only_fields = ["id", "email", "phone", "status", "roles", "created_at"]

    def get_roles(self, obj) -> list[str]:
        return sorted(obj.roles.values_list("role", flat=True))


class AddRoleSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=sorted(UserRole.SELF_ASSIGNABLE))
