"""Django Admin configuration for users."""

from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from users.models import OTPChallenge, PasswordResetGrant, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("email", "full_name", "phone", "role", "is_email_verified", "is_active", "is_staff", "created_at")
    list_filter = ("role", "is_active", "is_email_verified", "is_staff")
    search_fields = ("email", "full_name", "phone")
    ordering = ("-created_at",)
    readonly_fields = ("id", "last_login", "created_at", "updated_at", "terms_accepted_at")

    fieldsets = (
        (None, {"fields": ("id", "email", "phone", "full_name", "role")}),
        ("Security", {"fields": ("password", "is_active", "is_email_verified", "notifications_enabled")}),
        ("Permissions", {"fields": ("is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Timestamps", {"fields": ("terms_accepted_at", "last_login", "created_at", "updated_at")}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": ("email", "phone", "full_name", "role", "password1", "password2", "is_active", "is_staff"),
            },
        ),
    )


@admin.register(OTPChallenge)
class OTPChallengeAdmin(admin.ModelAdmin):
    list_display = ("user", "purpose", "attempts", "is_used", "expires_at", "created_at")
    list_filter = ("purpose", "is_used")
    search_fields = ("user__email", "user__phone")
    readonly_fields = ("id", "user", "purpose", "expires_at", "attempts", "max_attempts", "is_used", "invalidated_at", "created_at")
    exclude = ("code_hash",)


@admin.register(PasswordResetGrant)
class PasswordResetGrantAdmin(admin.ModelAdmin):
    list_display = ("user", "is_used", "expires_at", "created_at")
    list_filter = ("is_used",)
    search_fields = ("user__email",)
    readonly_fields = ("id", "user", "is_used", "expires_at", "created_at")
    exclude = ("token_hash",)
