"""Serializers for booking enquiries."""

from decimal import Decimal
from django.utils import timezone
from rest_framework import serializers

from bookings.models import Booking, BookingStatus
from hostels.models import Hostel, Room, StayDuration, VerificationStatus


def format_sharing_label(sharing: int | None) -> str:
    if sharing is None:
        return "General availability enquiry"
    if sharing == 1:
        return "Single room"
    if sharing == 2:
        return "Twin sharing"
    return f"{sharing} sharing"


class BookingSerializer(serializers.ModelSerializer):
    guest_name = serializers.SerializerMethodField(read_only=True)
    guest_phone = serializers.CharField(read_only=True)
    guest_email = serializers.CharField(read_only=True)
    hostel_id = serializers.UUIDField(source="hostel.id", read_only=True)
    hostel_name = serializers.CharField(source="hostel.name", read_only=True)
    hostel_city = serializers.CharField(source="hostel.city", read_only=True)

    def get_guest_name(self, obj: Booking) -> str:
        if obj.resident_id:
            return obj.resident.full_name or obj.guest_name or ""
        return obj.guest_name or ""

    class Meta:
        model = Booking
        fields = [
            "id",
            "reference",
            "guest_name",
            "guest_phone",
            "guest_email",
            "hostel_id",
            "hostel_name",
            "hostel_city",
            "room_sharing",
            "room_type",
            "stay_duration",
            "check_in_date",
            "check_out_date",
            "billable_days",
            "daily_rate",
            "monthly_rate",
            "estimated_total",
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
    stay_duration = serializers.ChoiceField(
        choices=StayDuration.choices,
        required=False,
        default=StayDuration.MONTHLY,
    )
    check_in_date = serializers.DateField(required=False, allow_null=True)
    check_out_date = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, max_length=500)

    def validate(self, attrs):
        hostel = Hostel.objects.filter(
            id=attrs["hostel_id"],
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
        ).first()
        if hostel is None:
            raise serializers.ValidationError({"hostel_id": ["Verified hostel not found."]})

        stay_duration = attrs.get("stay_duration") or StayDuration.MONTHLY.value
        sharing = attrs.get("room_sharing")
        check_in = attrs.get("check_in_date")
        check_out = attrs.get("check_out_date")

        if stay_duration == StayDuration.SHORT:
            if not hostel.supports_short_stay:
                raise serializers.ValidationError(
                    {"stay_duration": ["This hostel does not currently offer short-stay enquiries."]}
                )
            if sharing is None:
                raise serializers.ValidationError(
                    {"room_sharing": ["Please select a short-stay room option."]}
                )

            matching_rooms = list(
                Room.objects.filter(
                    hostel=hostel,
                    sharing=sharing,
                    supports_short_stay=True,
                    daily_rent__isnull=False,
                )
            )
            if not matching_rooms:
                raise serializers.ValidationError(
                    {"room_sharing": ["The selected room option is not available for short stay at this hostel."]}
                )
            available_rooms = [r for r in matching_rooms if r.available_beds > 0]
            if not available_rooms:
                raise serializers.ValidationError(
                    {"room_sharing": ["No beds are currently available for this short-stay room option."]}
                )

            if check_in is None:
                raise serializers.ValidationError({"check_in_date": ["Check-in date is required for short stays."]})
            if check_out is None:
                raise serializers.ValidationError({"check_out_date": ["Check-out date is required for short stays."]})

            today = timezone.localdate()
            if check_in < today:
                raise serializers.ValidationError({"check_in_date": ["Check-in date cannot be in the past."]})
            if check_out <= check_in:
                raise serializers.ValidationError(
                    {"check_out_date": ["Check-out date must be later than check-in date."]}
                )

            billable_days = (check_out - check_in).days
            if billable_days < 1 or billable_days > 365:
                raise serializers.ValidationError(
                    {"check_out_date": ["Short-stay duration must be between 1 and 365 days."]}
                )

            daily_rate = min(r.daily_rent for r in available_rooms)
            estimated_total = (daily_rate * Decimal(billable_days)).quantize(Decimal("0.01"))
            resolved_type = format_sharing_label(sharing)

            attrs["billable_days"] = billable_days
            attrs["daily_rate"] = daily_rate
            attrs["monthly_rate"] = None
            attrs["estimated_total"] = estimated_total
        else:
            if not hostel.supports_monthly_stay:
                raise serializers.ValidationError(
                    {"stay_duration": ["This hostel does not currently offer monthly stay enquiries."]}
                )
            if check_in is not None or check_out is not None:
                raise serializers.ValidationError(
                    {"check_in_date": ["Check-in and check-out dates are only valid for short-stay enquiries."]}
                )
            monthly_rate = None
            if sharing is not None:
                matching_rooms = list(
                    Room.objects.filter(
                        hostel=hostel,
                        sharing=sharing,
                        supports_monthly_stay=True,
                    )
                )
                if not matching_rooms:
                    raise serializers.ValidationError(
                        {"room_sharing": ["The selected room option is not available at this hostel."]}
                    )
                resolved_type = format_sharing_label(sharing)
                monthly_rate = min(r.monthly_rent for r in matching_rooms)
            else:
                raw_type = (attrs.get("room_type") or "").strip()
                resolved_type = raw_type if raw_type else "General availability enquiry"

            attrs["billable_days"] = None
            attrs["daily_rate"] = None
            attrs["monthly_rate"] = monthly_rate
            attrs["estimated_total"] = None

        attrs["hostel"] = hostel
        attrs["stay_duration"] = stay_duration
        attrs["resolved_room_type"] = resolved_type
        return attrs


class OwnerBookingStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=[BookingStatus.CONFIRMED, BookingStatus.CANCELLED])


class VisitorBookingCreateSerializer(serializers.Serializer):
    guest_name = serializers.CharField(max_length=150, required=True, allow_blank=False)
    guest_phone = serializers.CharField(max_length=20, required=True, allow_blank=False)
    guest_email = serializers.EmailField(required=True, allow_blank=False)
    hostel_id = serializers.UUIDField()
    room_sharing = serializers.IntegerField(required=False, allow_null=True, min_value=1, max_value=20)
    room_type = serializers.CharField(required=False, allow_blank=True, max_length=80)
    stay_duration = serializers.ChoiceField(
        choices=StayDuration.choices,
        required=False,
        default=StayDuration.MONTHLY,
    )
    check_in_date = serializers.DateField(required=False, allow_null=True)
    check_out_date = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, max_length=500)

    def validate(self, attrs):
        hostel = Hostel.objects.filter(
            id=attrs["hostel_id"],
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
        ).first()
        if hostel is None:
            raise serializers.ValidationError({"hostel_id": ["Verified hostel not found."]})

        stay_duration = attrs.get("stay_duration") or StayDuration.MONTHLY.value
        sharing = attrs.get("room_sharing")
        check_in = attrs.get("check_in_date")
        check_out = attrs.get("check_out_date")

        if stay_duration == StayDuration.SHORT:
            if not hostel.supports_short_stay:
                raise serializers.ValidationError(
                    {"stay_duration": ["This hostel does not currently offer short-stay enquiries."]}
                )
            if sharing is None:
                raise serializers.ValidationError(
                    {"room_sharing": ["Please select a short-stay room option."]}
                )

            matching_rooms = list(
                Room.objects.filter(
                    hostel=hostel,
                    sharing=sharing,
                    supports_short_stay=True,
                    daily_rent__isnull=False,
                )
            )
            if not matching_rooms:
                raise serializers.ValidationError(
                    {"room_sharing": ["The selected room option is not available for short stay at this hostel."]}
                )
            available_rooms = [r for r in matching_rooms if r.available_beds > 0]
            if not available_rooms:
                raise serializers.ValidationError(
                    {"room_sharing": ["No beds are currently available for this short-stay room option."]}
                )

            if check_in is None:
                raise serializers.ValidationError({"check_in_date": ["Check-in date is required for short stays."]})
            if check_out is None:
                raise serializers.ValidationError({"check_out_date": ["Check-out date is required for short stays."]})

            today = timezone.localdate()
            if check_in < today:
                raise serializers.ValidationError({"check_in_date": ["Check-in date cannot be in the past."]})
            if check_out <= check_in:
                raise serializers.ValidationError(
                    {"check_out_date": ["Check-out date must be later than check-in date."]}
                )

            billable_days = (check_out - check_in).days
            if billable_days < 1 or billable_days > 365:
                raise serializers.ValidationError(
                    {"check_out_date": ["Short-stay duration must be between 1 and 365 days."]}
                )

            daily_rate = min(r.daily_rent for r in available_rooms)
            estimated_total = (daily_rate * Decimal(billable_days)).quantize(Decimal("0.01"))
            resolved_type = format_sharing_label(sharing)

            attrs["billable_days"] = billable_days
            attrs["daily_rate"] = daily_rate
            attrs["monthly_rate"] = None
            attrs["estimated_total"] = estimated_total
        else:
            if not hostel.supports_monthly_stay:
                raise serializers.ValidationError(
                    {"stay_duration": ["This hostel does not currently offer monthly stay enquiries."]}
                )
            if check_in is not None or check_out is not None:
                raise serializers.ValidationError(
                    {"check_in_date": ["Check-in and check-out dates are only valid for short-stay enquiries."]}
                )
            monthly_rate = None
            if sharing is not None:
                matching_rooms = list(
                    Room.objects.filter(
                        hostel=hostel,
                        sharing=sharing,
                        supports_monthly_stay=True,
                    )
                )
                if not matching_rooms:
                    raise serializers.ValidationError(
                        {"room_sharing": ["The selected room option is not available at this hostel."]}
                    )
                resolved_type = format_sharing_label(sharing)
                monthly_rate = min(r.monthly_rent for r in matching_rooms)
            else:
                raw_type = (attrs.get("room_type") or "").strip()
                resolved_type = raw_type if raw_type else "General availability enquiry"

            attrs["billable_days"] = None
            attrs["daily_rate"] = None
            attrs["monthly_rate"] = monthly_rate
            attrs["estimated_total"] = None

        attrs["hostel"] = hostel
        attrs["stay_duration"] = stay_duration
        attrs["resolved_room_type"] = resolved_type
        return attrs
