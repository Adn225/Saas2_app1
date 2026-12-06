from rest_framework.permissions import BasePermission


def HasRole(*roles):
    """Fabrique de permission : l'utilisateur doit posséder au moins un des rôles."""

    class _HasRole(BasePermission):
        message = "Votre compte ne dispose pas du rôle requis."

        def has_permission(self, request, view):
            user = request.user
            return bool(user and user.is_authenticated and user.has_role(*roles))

    return _HasRole


IsParent = HasRole("parent")
IsTeacher = HasRole("teacher")
IsOps = HasRole("ops_admin", "super_admin")
IsSuperAdmin = HasRole("super_admin")
