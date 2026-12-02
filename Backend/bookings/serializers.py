"""Serializers for booking enquiries."""

from rest_framework import serializers

from bookings.models import Booking, BookingStatus
from hostels.models import Hostel, Room, VerificationStatus


def format_sharing_label(sharing: int | None) -> str:
    if sharing is None:
        return "General availability enquiry"
    if sharing == 1:
        return "Single room"
    if sharing == 2:
        return "Twin sharing"
    return f"{sharing} sharing"


class BookingSerializer(serializers.ModelSerializer):
    guest_name = serializers.CharField(source="resident.full_name", read_only=True)
    hostel_id = serializers.UUIDField(source="hostel.id", read_only=True)
    hostel_name = serializers.CharField(source="hostel.name", read_only=True)
    hostel_city = serializers.CharField(source="hostel.city", read_only=True)

    class Meta:
        model = Booking
        fields = [
            "id",
            "reference",
            "guest_name",
            "hostel_id",
            "hostel_name",
            "hostel_city",
            "room_sharing",
            "room_type",
            "notes",
            "status",
            "status_updated_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class BookingCreateSerializer(serializers.Serializer):
    hostel_id = serializers.UUIDField()
    room_sharing = serializers.IntegerField(required=False, allow_null=True, min_value=1, max_value=20)
    room_type = serializers.CharField(required=False, allow_blank=True, max_length=80)
    notes = serializers.CharField(required=False, allow_blank=True, max_length=500)

    def validate(self, attrs):
        hostel = Hostel.objects.filter(
            id=attrs["hostel_id"],
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
        ).first()
        if hostel is None:
            raise serializers.ValidationError({"hostel_id": ["Verified hostel not found."]})

        sharing = attrs.get("room_sharing")
        if sharing is not None:
            if not Room.objects.filter(hostel=hostel, sharing=sharing).exists():
                raise serializers.ValidationError(
                    {"room_sharing": ["The selected room option is not available at this hostel."]}
                )
            resolved_type = format_sharing_label(sharing)
        else:
            raw_type = (attrs.get("room_type") or "").strip()
            resolved_type = raw_type if raw_type else "General availability enquiry"

        attrs["hostel"] = hostel
        attrs["resolved_room_type"] = resolved_type
        return attrs


class OwnerBookingStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=[BookingStatus.CONFIRMED, BookingStatus.CANCELLED])
