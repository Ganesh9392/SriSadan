"""Serializers for public discovery and owner property management."""

from decimal import Decimal
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from hostels.image_utils import build_hostel_media_url, validate_and_sanitize_image
from hostels.models import (
    AccommodationType,
    ApplicationStatus,
    Facility,
    Favorite,
    Floor,
    FoodMenu,
    Hostel,
    HostelApplication,
    HostelPhoto,
    PhotoCategory,
    Room,
    VerificationStatus,
)
from users.validators import normalize_phone_number


class FacilitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Facility
        fields = ["id", "slug", "title", "description", "icon", "display_order"]
        read_only_fields = fields


class HostelSummarySerializer(serializers.ModelSerializer):
    rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()
    monthly_rent = serializers.SerializerMethodField()
    daily_rent = serializers.SerializerMethodField()
    rooms_count = serializers.SerializerMethodField()
    floors_count = serializers.SerializerMethodField()
    total_beds = serializers.SerializerMethodField()
    available_beds = serializers.SerializerMethodField()
    cover_image = serializers.SerializerMethodField()
    facilities = serializers.SerializerMethodField()

    class Meta:
        model = Hostel
        fields = [
            "id",
            "slug",
            "name",
            "city",
            "locality",
            "accommodation_type",
            "rating",
            "review_count",
            "monthly_rent",
            "daily_rent",
            "supports_monthly_stay",
            "supports_short_stay",
            "rooms_count",
            "floors_count",
            "total_beds",
            "available_beds",
            "has_lift",
            "cover_image",
            "description",
            "facilities",
        ]
        read_only_fields = fields

    def _is_preview(self) -> bool:
        return bool(self.context.get("owner_preview", False))

    def get_rating(self, obj: Hostel) -> float:
        raw = getattr(obj, "effective_rating", None)
        if raw is None:
            return 0.0
        return round(float(raw), 1)

    def get_review_count(self, obj: Hostel) -> int:
        return int(getattr(obj, "published_review_count", 0) or 0)

    def get_monthly_rent(self, obj: Hostel) -> str:
        rent = getattr(obj, "effective_monthly_rent", None)
        if rent is None:
            rent = obj.starting_monthly_rent
        return f"{Decimal(rent):.2f}"

    def get_daily_rent(self, obj: Hostel) -> str | None:
        rent = getattr(obj, "min_room_daily_rent", None)
        if rent is None:
            return None
        return f"{Decimal(rent):.2f}"

    def get_rooms_count(self, obj: Hostel) -> int:
        return int(getattr(obj, "rooms_count", 0) or 0)

    def get_floors_count(self, obj: Hostel) -> int:
        return int(getattr(obj, "floors_count", 0) or 0)

    def get_total_beds(self, obj: Hostel) -> int:
        return int(getattr(obj, "total_beds_count", 0) or 0)

    def get_available_beds(self, obj: Hostel) -> int:
        return int(getattr(obj, "available_beds_count", 0) or 0)

    def get_cover_image(self, obj: Hostel) -> str:
        if obj.cover_image:
            return build_hostel_media_url(
                obj,
                obj.cover_image,
                request=self.context.get("request"),
                include_private_signature=self._is_preview(),
            )
        photos = list(obj.photos.all())
        preferred = next(
            (p for p in photos if p.category == PhotoCategory.HOSTEL_BUILDING and p.image),
            None,
        ) or next((p for p in photos if p.image), None)
        if preferred:
            return build_hostel_media_url(
                obj,
                preferred.image,
                request=self.context.get("request"),
                include_private_signature=self._is_preview(),
            )
        return ""

    def get_facilities(self, obj: Hostel) -> list[str]:
        return [f.title for f in obj.facilities.all()]


class HostelDetailSerializer(HostelSummarySerializer):
    facility_items = FacilitySerializer(source="facilities", many=True, read_only=True)

    class Meta(HostelSummarySerializer.Meta):
        fields = HostelSummarySerializer.Meta.fields + [
            "address",
            "state",
            "district",
            "pincode",
            "contact_phone",
            "contact_email",
            "verification_status",
            "food_note",
            "meal_timings",
            "facility_items",
        ]


class HostelApplySerializer(serializers.Serializer):
    owner_contact_name = serializers.CharField(max_length=150)
    contact_phone = serializers.CharField(max_length=25)
    name = serializers.CharField(max_length=200)
    city = serializers.CharField(max_length=100)
    locality = serializers.CharField(max_length=150)
    accommodation_type = serializers.ChoiceField(choices=AccommodationType.choices)
    starting_monthly_rent = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("1.00")
    )
    address = serializers.CharField(min_length=10, max_length=1000)

    def validate_contact_phone(self, value: str) -> str:
        try:
            return normalize_phone_number(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Enter a valid hostel name.")
        return cleaned

    def validate_city(self, value: str) -> str:
        cleaned = " ".join(value.split())
        if len(cleaned) < 2:
            raise serializers.ValidationError("Choose or enter a valid city.")
        return cleaned

    def validate_locality(self, value: str) -> str:
        cleaned = " ".join(value.split())
        if len(cleaned) < 2:
            raise serializers.ValidationError("Enter a valid locality or area.")
        return cleaned


class HostelApplicationCreateSerializer(serializers.Serializer):
    owner_contact_name = serializers.CharField(max_length=150)
    contact_phone = serializers.CharField(max_length=25)
    name = serializers.CharField(max_length=200)
    city = serializers.CharField(max_length=100)
    locality = serializers.CharField(max_length=150)
    accommodation_type = serializers.ChoiceField(choices=AccommodationType.choices)
    starting_monthly_rent = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("1.00")
    )
    address = serializers.CharField(min_length=10, max_length=1000)

    def validate_contact_phone(self, value: str) -> str:
        try:
            return normalize_phone_number(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Enter a valid hostel name.")
        return cleaned

    def validate_city(self, value: str) -> str:
        cleaned = " ".join(value.split())
        if len(cleaned) < 2:
            raise serializers.ValidationError("Choose or enter a valid city.")
        return cleaned

    def validate_locality(self, value: str) -> str:
        cleaned = " ".join(value.split())
        if len(cleaned) < 2:
            raise serializers.ValidationError("Enter a valid locality or area.")
        return cleaned

    def create(self, validated_data):
        return HostelApplication.objects.create(
            owner_name=validated_data["owner_contact_name"],
            contact_phone=validated_data["contact_phone"],
            hostel_name=validated_data["name"],
            city=validated_data["city"],
            locality=validated_data["locality"],
            accommodation_type=validated_data["accommodation_type"],
            starting_monthly_rent=validated_data["starting_monthly_rent"],
            address=validated_data["address"],
        )


class HostelApplicationSerializer(serializers.ModelSerializer):
    class Meta:
        model = HostelApplication
        fields = [
            "id",
            "owner_name",
            "contact_phone",
            "hostel_name",
            "city",
            "locality",
            "accommodation_type",
            "starting_monthly_rent",
            "address",
            "status",
            "admin_notes",
            "reviewed_at",
            "reviewed_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class HostelApplicationReviewSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=[(ApplicationStatus.APPROVED, "Approved"), (ApplicationStatus.REJECTED, "Rejected")]
    )
    admin_notes = serializers.CharField(max_length=1000, allow_blank=True, required=False)

    def validate_admin_notes(self, value: str) -> str:
        return value.strip()


class OwnerHostelProfileSerializer(serializers.ModelSerializer):
    cover_image = serializers.SerializerMethodField()
    floors_count = serializers.SerializerMethodField()
    rooms_count = serializers.SerializerMethodField()
    total_beds = serializers.SerializerMethodField()
    effective_monthly_rent = serializers.SerializerMethodField()

    class Meta:
        model = Hostel
        fields = [
            "id",
            "slug",
            "name",
            "owner_contact_name",
            "contact_phone",
            "contact_email",
            "address",
            "description",
            "city",
            "locality",
            "state",
            "district",
            "pincode",
            "accommodation_type",
            "starting_monthly_rent",
            "effective_monthly_rent",
            "supports_monthly_stay",
            "supports_short_stay",
            "has_lift",
            "cover_image",
            "verification_status",
            "is_active",
            "verified_at",
            "rejection_reason",
            "floors_count",
            "rooms_count",
            "total_beds",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "slug",
            "cover_image",
            "verification_status",
            "is_active",
            "verified_at",
            "rejection_reason",
            "floors_count",
            "rooms_count",
            "total_beds",
            "effective_monthly_rent",
            "updated_at",
        ]

    def validate_contact_phone(self, value: str) -> str:
        try:
            return normalize_phone_number(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)

    def validate_starting_monthly_rent(self, value: Decimal) -> Decimal:
        if value <= 0:
            raise serializers.ValidationError("Monthly rent must be greater than zero.")
        return value

    def validate_city(self, value: str) -> str:
        cleaned = " ".join(value.split())
        if len(cleaned) < 2:
            raise serializers.ValidationError("Choose or enter a valid city.")
        return cleaned

    def validate_locality(self, value: str) -> str:
        cleaned = " ".join(value.split())
        if len(cleaned) < 2:
            raise serializers.ValidationError("Enter a valid locality or area.")
        return cleaned

    def get_cover_image(self, obj: Hostel) -> str:
        return build_hostel_media_url(
            obj,
            obj.cover_image,
            request=self.context.get("request"),
            include_private_signature=True,
        )

    def get_floors_count(self, obj: Hostel) -> int:
        return int(getattr(obj, "floors_count", obj.floors.count()))

    def get_rooms_count(self, obj: Hostel) -> int:
        return int(getattr(obj, "rooms_count", obj.rooms.count()))

    def get_total_beds(self, obj: Hostel) -> int:
        val = getattr(obj, "total_beds_count", None)
        if val is not None:
            return int(val)
        return sum(r.total_beds for r in obj.rooms.all())

    def get_effective_monthly_rent(self, obj: Hostel) -> str:
        val = getattr(obj, "effective_monthly_rent", None)
        if val is not None:
            return f"{Decimal(val):.2f}"
        return f"{obj.starting_monthly_rent:.2f}"


class CoverImageUploadSerializer(serializers.Serializer):
    cover_image = serializers.ImageField()

    def validate_cover_image(self, value):
        return validate_and_sanitize_image(value)


class FloorSerializer(serializers.ModelSerializer):
    room_count = serializers.SerializerMethodField()

    class Meta:
        model = Floor
        fields = ["id", "number", "label", "room_count"]
        read_only_fields = ["id", "room_count"]

    def get_room_count(self, obj: Floor) -> int:
        return int(getattr(obj, "room_count", obj.rooms.count()))

    def validate_number(self, value: int) -> int:
        if value < 1:
            raise serializers.ValidationError("Floor number must be at least 1.")
        hostel = self.context["hostel"]
        qs = Floor.objects.filter(hostel=hostel, number=value)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(f"Floor {value} already exists for your hostel.")
        return value


class RoomSerializer(serializers.ModelSerializer):
    floor_id = serializers.UUIDField(write_only=False)
    floor_number = serializers.IntegerField(source="floor.number", read_only=True)
    available_beds = serializers.IntegerField(read_only=True)
    image = serializers.SerializerMethodField()

    class Meta:
        model = Room
        fields = [
            "id",
            "floor_id",
            "floor_number",
            "room_number",
            "sharing",
            "total_beds",
            "filled_beds",
            "available_beds",
            "monthly_rent",
            "daily_rent",
            "supports_monthly_stay",
            "supports_short_stay",
            "features",
            "image",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "floor_number", "available_beds", "image", "created_at", "updated_at"]

    def get_image(self, obj: Room) -> str:
        return build_hostel_media_url(
            obj.hostel,
            obj.image,
            request=self.context.get("request"),
            include_private_signature=bool(self.context.get("owner_preview", False)),
        )

    def validate_floor_id(self, value):
        hostel = self.context["hostel"]
        if not Floor.objects.filter(id=value, hostel=hostel).exists():
            raise serializers.ValidationError("Selected floor does not belong to your hostel.")
        return value

    def validate_room_number(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Room number is required.")
        hostel = self.context["hostel"]
        qs = Room.objects.filter(hostel=hostel, room_number=cleaned)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(f"Room {cleaned} already exists in your hostel.")
        return cleaned

    def validate_sharing(self, value: int) -> int:
        if value < 1 or value > 20:
            raise serializers.ValidationError("Sharing capacity must be between 1 and 20.")
        return value

    def validate_total_beds(self, value: int) -> int:
        if value < 1 or value > 20:
            raise serializers.ValidationError("Total beds must be between 1 and 20.")
        return value

    def validate_monthly_rent(self, value: Decimal) -> Decimal:
        if value <= 0:
            raise serializers.ValidationError("Monthly rent must be greater than zero.")
        return value

    def validate_daily_rent(self, value: Decimal | None) -> Decimal | None:
        if value is not None and value <= 0:
            raise serializers.ValidationError("Daily rent must be greater than zero.")
        return value

    def validate_features(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError("Features must be a list of strings.")
        cleaned = [str(item).strip() for item in value if str(item).strip()]
        return cleaned[:10]

    def validate(self, attrs):
        total_beds = attrs.get("total_beds", self.instance.total_beds if self.instance else None)
        filled_beds = attrs.get("filled_beds", self.instance.filled_beds if self.instance else 0)
        if total_beds is not None and filled_beds is not None:
            if filled_beds < 0:
                raise serializers.ValidationError({"filled_beds": ["Filled beds cannot be negative."]})
            if filled_beds > total_beds:
                raise serializers.ValidationError(
                    {"total_beds": ["Total beds cannot be less than currently filled beds."]}
                )

        supports_monthly = attrs.get(
            "supports_monthly_stay",
            self.instance.supports_monthly_stay if self.instance else True,
        )
        supports_short = attrs.get(
            "supports_short_stay",
            self.instance.supports_short_stay if self.instance else False,
        )
        daily_rent = attrs.get("daily_rent", self.instance.daily_rent if self.instance else None)

        if "daily_rent" in attrs and attrs["daily_rent"] is not None and "supports_short_stay" not in attrs:
            supports_short = True
            attrs["supports_short_stay"] = True

        if not supports_monthly and not supports_short:
            raise serializers.ValidationError(
                {"supports_monthly_stay": ["Enable at least Monthly Stay or Short Stay for this room."]}
            )
        if supports_short and daily_rent is None:
            raise serializers.ValidationError(
                {"daily_rent": ["Daily rent is required when Short Stay is enabled for this room."]}
            )
        return attrs

    def _sync_hostel_stay_support(self, hostel: Hostel, room: Room):
        update_fields = []
        if room.supports_short_stay and room.daily_rent is not None and not hostel.supports_short_stay:
            hostel.supports_short_stay = True
            update_fields.append("supports_short_stay")
        if room.supports_monthly_stay and not hostel.supports_monthly_stay:
            hostel.supports_monthly_stay = True
            update_fields.append("supports_monthly_stay")
        if update_fields:
            update_fields.append("updated_at")
            hostel.save(update_fields=update_fields)

    def create(self, validated_data):
        floor_id = validated_data.pop("floor_id")
        hostel = self.context["hostel"]
        floor = Floor.objects.get(id=floor_id, hostel=hostel)
        room = Room.objects.create(hostel=hostel, floor=floor, **validated_data)
        self._sync_hostel_stay_support(hostel, room)
        return room

    def update(self, instance, validated_data):
        floor_id = validated_data.pop("floor_id", None)
        if floor_id is not None:
            instance.floor = Floor.objects.get(id=floor_id, hostel=self.context["hostel"])
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()
        self._sync_hostel_stay_support(self.context["hostel"], instance)
        return instance


class RoomOccupancyUpdateSerializer(serializers.Serializer):
    delta = serializers.IntegerField(required=False, min_value=-20, max_value=20)
    filled_beds = serializers.IntegerField(required=False, min_value=0, max_value=20)

    def validate(self, attrs):
        if "delta" not in attrs and "filled_beds" not in attrs:
            raise serializers.ValidationError("Provide either delta or filled_beds.")
        if "delta" in attrs and "filled_beds" in attrs:
            raise serializers.ValidationError("Provide only one of delta or filled_beds.")
        return attrs


class OwnerFacilitiesUpdateSerializer(serializers.Serializer):
    facility_ids = serializers.ListField(
        child=serializers.UUIDField(),
        allow_empty=True,
    )

    def validate_facility_ids(self, value):
        return list(dict.fromkeys(value))


class FoodMenuDaySerializer(serializers.ModelSerializer):
    day = serializers.CharField(source="get_day_of_week_display", read_only=True)

    class Meta:
        model = FoodMenu
        fields = ["day_of_week", "day", "morning", "afternoon", "night", "updated_at"]
        read_only_fields = ["day", "updated_at"]


class FoodMenuDayInputSerializer(serializers.Serializer):
    day_of_week = serializers.IntegerField(min_value=0, max_value=6)
    morning = serializers.CharField(max_length=255, allow_blank=True)
    afternoon = serializers.CharField(max_length=255, allow_blank=True)
    night = serializers.CharField(max_length=255, allow_blank=True)


class MealTimingsSerializer(serializers.Serializer):
    morning = serializers.CharField(max_length=60, allow_blank=True)
    afternoon = serializers.CharField(max_length=60, allow_blank=True)
    night = serializers.CharField(max_length=60, allow_blank=True)


class OwnerFoodMenuUpdateSerializer(serializers.Serializer):
    food_note = serializers.CharField(max_length=1000, allow_blank=True)
    meal_timings = MealTimingsSerializer()
    menu = FoodMenuDayInputSerializer(many=True)

    def validate_menu(self, value):
        seen = set()
        for entry in value:
            day = entry["day_of_week"]
            if day in seen:
                raise serializers.ValidationError("Duplicate weekday entries are not allowed.")
            seen.add(day)
        return value


LEGACY_PHOTO_CATEGORY_MAP = {
    "Hall": PhotoCategory.HALL_COMMON_AREA.value,
    "Others": PhotoCategory.TERRACE_OTHER_AREAS.value,
}


class HostelPhotoSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()

    class Meta:
        model = HostelPhoto
        fields = ["id", "category", "title", "image", "created_at"]
        read_only_fields = fields

    def get_image(self, obj: HostelPhoto) -> str:
        return build_hostel_media_url(
            obj.hostel,
            obj.image,
            request=self.context.get("request"),
            include_private_signature=bool(self.context.get("owner_preview", False)),
        )

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["category"] = LEGACY_PHOTO_CATEGORY_MAP.get(data.get("category"), data.get("category"))
        return data


class HostelPhotoUploadSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=150)
    category = serializers.ChoiceField(choices=PhotoCategory.choices)
    image = serializers.ImageField()

    def to_internal_value(self, data):
        if hasattr(data, "copy"):
            mutable = data.copy()
        elif isinstance(data, dict):
            mutable = dict(data)
        else:
            mutable = data
        if isinstance(mutable, dict) and mutable.get("category") in LEGACY_PHOTO_CATEGORY_MAP:
            mutable["category"] = LEGACY_PHOTO_CATEGORY_MAP[mutable["category"]]
        return super().to_internal_value(mutable)

    def validate_title(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Please enter a short title for this photo.")
        return cleaned

    def validate_image(self, value):
        return validate_and_sanitize_image(value)


class FavoriteCreateSerializer(serializers.Serializer):
    hostel_id = serializers.UUIDField()

    def validate_hostel_id(self, value):
        if not Hostel.objects.filter(
            id=value,
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
        ).exists():
            raise serializers.ValidationError("Verified hostel not found.")
        return value
