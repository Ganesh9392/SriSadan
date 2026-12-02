"""Serializers for reviews, weekly updates, and contact enquiries."""

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from interactions.models import ContactInquiry, InquiryKind, Review, WeeklyUpdate
from users.validators import normalize_phone_number


class PublicReviewSerializer(serializers.ModelSerializer):
    resident_name = serializers.CharField(source="resident.full_name", read_only=True)

    class Meta:
        model = Review
        fields = [
            "id",
            "resident_name",
            "rating",
            "comment",
            "owner_reply",
            "owner_replied_at",
            "status",
            "created_at",
        ]
        read_only_fields = fields


class ReviewCreateSerializer(serializers.Serializer):
    rating = serializers.IntegerField(min_value=1, max_value=5)
    comment = serializers.CharField(min_length=8, max_length=1500)

    def validate_comment(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 8:
            raise serializers.ValidationError("Please write at least 8 characters in your review.")
        return cleaned


class OwnerReviewReplySerializer(serializers.Serializer):
    owner_reply = serializers.CharField(min_length=2, max_length=1000)

    def validate_owner_reply(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Please enter a reply.")
        return cleaned


class WeeklyUpdateSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.full_name", read_only=True)

    class Meta:
        model = WeeklyUpdate
        fields = ["id", "message", "author_name", "created_at"]
        read_only_fields = fields


class WeeklyUpdateCreateSerializer(serializers.Serializer):
    message = serializers.CharField(min_length=5, max_length=240)

    def validate_message(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 5:
            raise serializers.ValidationError("Update message must be at least 5 characters.")
        if len(cleaned) > 240:
            raise serializers.ValidationError("Update message must not exceed 240 characters.")
        return cleaned


class ContactInquiryCreateSerializer(serializers.Serializer):
    name = serializers.CharField(min_length=2, max_length=150)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=25)
    kind = serializers.ChoiceField(choices=InquiryKind.choices)
    message = serializers.CharField(min_length=8, max_length=2000)

    def validate_phone(self, value: str) -> str:
        try:
            return normalize_phone_number(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)

    def validate_name(self, value: str) -> str:
        return value.strip()

    def validate_email(self, value: str) -> str:
        return value.strip().lower()

    def validate_message(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 8:
            raise serializers.ValidationError("Message must be at least 8 characters.")
        return cleaned
