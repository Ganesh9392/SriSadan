"""Object-level permissions for hostels."""

from rest_framework.permissions import BasePermission


class IsHostelOwner(BasePermission):
    message = "You do not have permission to access this property."

    def has_object_permission(self, request, view, obj):
        hostel = getattr(obj, "hostel", obj)
        return bool(request.user and request.user.is_authenticated and hostel.owner_id == request.user.id)
