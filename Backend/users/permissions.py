"""Role-based DRF permission classes."""

from rest_framework.permissions import BasePermission
from users.models import UserRole


class IsResident(BasePermission):
    message = "Resident access is required."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_active
            and request.user.role == UserRole.RESIDENT
        )


class IsOwner(BasePermission):
    message = "Property owner access is required."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_active
            and request.user.role == UserRole.OWNER
        )


class IsEmailVerified(BasePermission):
    message = "Please verify your email address before performing this action."

    def has_permission(self, request, view):
        from django.conf import settings

        if not getattr(settings, "EMAIL_VERIFICATION_REQUIRED", True):
            return True
        return bool(request.user and request.user.is_authenticated and request.user.is_email_verified)
