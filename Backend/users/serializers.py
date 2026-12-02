"""Serializers for user authentication and recovery."""

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from users.models import User, UserRole
from users.validators import normalize_email_address, normalize_phone_number


class UserPublicSerializer(serializers.ModelSerializer):
    has_hostel = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "full_name",
            "email",
            "phone",
            "role",
            "is_email_verified",
            "notifications_enabled",
            "has_hostel",
            "created_at",
        ]
        read_only_fields = fields

    def get_has_hostel(self, obj: User) -> bool:
        if obj.role != UserRole.OWNER:
            return False
        return obj.hostels.exists()


PUBLIC_ROLE_CHOICES = [
    (UserRole.RESIDENT, UserRole.RESIDENT.label),
    (UserRole.OWNER, UserRole.OWNER.label),
]


class RegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=25)
    role = serializers.ChoiceField(choices=PUBLIC_ROLE_CHOICES)
    password = serializers.CharField(write_only=True, min_length=8)
    confirmation = serializers.CharField(write_only=True, min_length=8)
    terms_accepted = serializers.BooleanField()

    def validate_full_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Please enter your full name.")
        return cleaned

    def validate_email(self, value: str) -> str:
        normalized = normalize_email_address(value)
        if User.objects.filter(email=normalized).exists():
            raise serializers.ValidationError("An account with this email address already exists.")
        return normalized

    def validate_phone(self, value: str) -> str:
        try:
            normalized = normalize_phone_number(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)
        if User.objects.filter(phone=normalized).exists():
            raise serializers.ValidationError("An account with this phone number already exists.")
        return normalized

    def validate_terms_accepted(self, value: bool) -> bool:
        if not value:
            raise serializers.ValidationError("You must accept the terms to create an account.")
        return value

    def validate(self, attrs):
        if attrs["password"] != attrs["confirmation"]:
            raise serializers.ValidationError({"confirmation": ["The passwords do not match."]})
        candidate = User(
            full_name=attrs["full_name"],
            email=attrs["email"],
            phone=attrs["phone"],
            role=attrs["role"],
        )
        try:
            validate_password(attrs["password"], user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})
        return attrs


class LoginSerializer(serializers.Serializer):
    identity = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True)
    role = serializers.ChoiceField(choices=PUBLIC_ROLE_CHOICES)
    remember = serializers.BooleanField(required=False, default=True)


class EmailVerificationSendSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value: str) -> str:
        return normalize_email_address(value)


class EmailVerificationVerifySerializer(serializers.Serializer):
    email = serializers.EmailField()
    otp = serializers.RegexField(regex=r"^\d{6}$", error_messages={"invalid": "Enter a 6-digit verification code."})

    def validate_email(self, value: str) -> str:
        return normalize_email_address(value)


class ForgotPasswordSerializer(serializers.Serializer):
    identity = serializers.CharField(max_length=150)


class VerifyOTPSerializer(serializers.Serializer):
    identity = serializers.CharField(max_length=150)
    otp = serializers.RegexField(regex=r"^\d{6}$", error_messages={"invalid": "Enter a 6-digit verification code."})


class ResetPasswordSerializer(serializers.Serializer):
    reset_token = serializers.CharField(max_length=256)
    password = serializers.CharField(write_only=True, min_length=8)
    confirmation = serializers.CharField(write_only=True, min_length=8)

    def validate(self, attrs):
        if attrs["password"] != attrs["confirmation"]:
            raise serializers.ValidationError({"confirmation": ["The passwords do not match."]})
        try:
            validate_password(attrs["password"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})
        return attrs
