"""Hostel, Floor, Room, Facility, FoodMenu, HostelPhoto, and Favorite models."""

from decimal import Decimal
import uuid
from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import F, Q


class AccommodationType(models.TextChoices):
    BOYS = "Boys", "Boys"
    GIRLS = "Girls", "Girls"
    CO_LIVING = "Co-Living", "Co-Living"


class StayDuration(models.TextChoices):
    MONTHLY = "Monthly Stay", "Monthly Stay"
    SHORT = "Short Stay", "Short Stay"


class VerificationStatus(models.TextChoices):
    PENDING = "pending", "Pending verification"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"
    SUSPENDED = "suspended", "Suspended"


class PhotoCategory(models.TextChoices):
    HOSTEL_BUILDING = "Hostel Building", "Hostel Building"
    ROOMS = "Rooms", "Rooms"
    HALL_COMMON_AREA = "Hall / Common Area", "Hall / Common Area"
    BALCONY = "Balcony", "Balcony"
    DINING_AREA = "Dining Area", "Dining Area"
    CCTV_SECURITY = "CCTV Security", "CCTV Security"
    WASHROOMS = "Washrooms", "Washrooms"
    TERRACE_OTHER_AREAS = "Terrace / Other Areas", "Terrace / Other Areas"


def default_meal_timings() -> dict:
    return {
        "morning": "7:30–9:00",
        "afternoon": "12:30–2:00",
        "night": "7:30–9:00",
    }


def hostel_cover_upload_path(instance, filename: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "jpg"
    return f"hostels/{instance.id}/cover/{uuid.uuid4().hex}.{ext}"


def hostel_gallery_upload_path(instance, filename: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "jpg"
    return f"hostels/{instance.hostel_id}/gallery/{uuid.uuid4().hex}.{ext}"


def room_image_upload_path(instance, filename: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "jpg"
    return f"hostels/{instance.hostel_id}/rooms/{uuid.uuid4().hex}.{ext}"


class Facility(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    slug = models.SlugField(max_length=80, unique=True)
    title = models.CharField(max_length=100, unique=True)
    description = models.TextField()
    icon = models.CharField(max_length=40, default="sparkles")
    display_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        verbose_name_plural = "Facilities"
        ordering = ["display_order", "title"]

    def __str__(self) -> str:
        return self.title


class Hostel(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="hostels",
    )
    owner_contact_name = models.CharField(max_length=150)
    contact_phone = models.CharField(max_length=20)
    contact_email = models.EmailField(blank=True)

    name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True)
    city = models.CharField(max_length=100, db_index=True)
    locality = models.CharField(max_length=150)
    address = models.TextField()
    state = models.CharField(max_length=100, blank=True)
    district = models.CharField(max_length=100, blank=True)
    pincode = models.CharField(max_length=12, blank=True)

    accommodation_type = models.CharField(
        max_length=20,
        choices=AccommodationType.choices,
        default=AccommodationType.CO_LIVING,
        db_index=True,
    )
    starting_monthly_rent = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("1.00"))],
    )
    supports_monthly_stay = models.BooleanField(default=True, db_index=True)
    supports_short_stay = models.BooleanField(default=False, db_index=True)
    description = models.TextField(blank=True)
    has_lift = models.BooleanField(default=False)
    cover_image = models.ImageField(upload_to=hostel_cover_upload_path, null=True, blank=True)

    verification_status = models.CharField(
        max_length=20,
        choices=VerificationStatus.choices,
        default=VerificationStatus.PENDING,
        db_index=True,
    )
    is_active = models.BooleanField(default=True, db_index=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="verified_hostels",
    )
    rejection_reason = models.TextField(blank=True)

    food_note = models.TextField(blank=True)
    meal_timings = models.JSONField(default=default_meal_timings)
    facilities = models.ManyToManyField(Facility, blank=True, related_name="hostels")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(starting_monthly_rent__gt=0),
                name="hostel_starting_rent_gt_zero",
            ),
        ]
        indexes = [
            models.Index(fields=["verification_status", "is_active", "city", "accommodation_type"]),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.city})"


class Floor(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    hostel = models.ForeignKey(Hostel, on_delete=models.CASCADE, related_name="floors")
    number = models.PositiveSmallIntegerField(validators=[MinValueValidator(1)])
    label = models.CharField(max_length=50, blank=True)

    class Meta:
        ordering = ["number"]
        constraints = [
            models.UniqueConstraint(fields=["hostel", "number"], name="unique_floor_number_per_hostel"),
            models.CheckConstraint(condition=Q(number__gte=1), name="floor_number_gte_1"),
        ]

    def __str__(self) -> str:
        return f"{self.hostel.name} – Floor {self.number}"


class Room(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    hostel = models.ForeignKey(Hostel, on_delete=models.CASCADE, related_name="rooms")
    floor = models.ForeignKey(Floor, on_delete=models.PROTECT, related_name="rooms")
    room_number = models.CharField(max_length=20)
    sharing = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(20)])
    total_beds = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(20)])
    filled_beds = models.PositiveSmallIntegerField(default=0, validators=[MinValueValidator(0)])
    monthly_rent = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("1.00"))],
    )
    daily_rent = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal("1.00"))],
    )
    supports_monthly_stay = models.BooleanField(default=True, db_index=True)
    supports_short_stay = models.BooleanField(default=False, db_index=True)
    features = models.JSONField(default=list, blank=True)
    image = models.ImageField(upload_to=room_image_upload_path, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["floor__number", "room_number"]
        constraints = [
            models.UniqueConstraint(fields=["hostel", "room_number"], name="unique_room_number_per_hostel"),
            models.CheckConstraint(condition=Q(sharing__gte=1), name="room_sharing_gte_1"),
            models.CheckConstraint(condition=Q(total_beds__gte=1), name="room_total_beds_gte_1"),
            models.CheckConstraint(condition=Q(filled_beds__gte=0), name="room_filled_beds_gte_0"),
            models.CheckConstraint(condition=Q(filled_beds__lte=F("total_beds")), name="room_filled_lte_total"),
            models.CheckConstraint(condition=Q(monthly_rent__gt=0), name="room_rent_gt_zero"),
            models.CheckConstraint(
                condition=Q(daily_rent__isnull=True) | Q(daily_rent__gt=0),
                name="room_daily_rent_gt_zero",
            ),
        ]

    @property
    def available_beds(self) -> int:
        return self.total_beds - self.filled_beds

    def __str__(self) -> str:
        return f"{self.hostel.name} – Room {self.room_number}"


class FoodMenu(models.Model):
    DAYS = [
        (0, "Monday"),
        (1, "Tuesday"),
        (2, "Wednesday"),
        (3, "Thursday"),
        (4, "Friday"),
        (5, "Saturday"),
        (6, "Sunday"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    hostel = models.ForeignKey(Hostel, on_delete=models.CASCADE, related_name="food_menus")
    day_of_week = models.PositiveSmallIntegerField(choices=DAYS)
    morning = models.CharField(max_length=255, blank=True)
    afternoon = models.CharField(max_length=255, blank=True)
    night = models.CharField(max_length=255, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["day_of_week"]
        constraints = [
            models.UniqueConstraint(fields=["hostel", "day_of_week"], name="unique_food_day_per_hostel"),
            models.CheckConstraint(
                condition=Q(day_of_week__gte=0) & Q(day_of_week__lte=6),
                name="food_day_of_week_0_to_6",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.hostel.name} – {self.get_day_of_week_display()}"


class HostelPhoto(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    hostel = models.ForeignKey(Hostel, on_delete=models.CASCADE, related_name="photos")
    category = models.CharField(
        max_length=30,
        choices=PhotoCategory.choices,
        default=PhotoCategory.TERRACE_OTHER_AREAS,
    )
    title = models.CharField(max_length=150)
    image = models.ImageField(upload_to=hostel_gallery_upload_path)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.hostel.name} – {self.title}"


class Area(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    city = models.CharField(max_length=100, db_index=True)
    name = models.CharField(max_length=150)
    normalized_city = models.CharField(max_length=100, db_index=True)
    normalized_name = models.CharField(max_length=150)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["city", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["normalized_city", "normalized_name"],
                name="unique_normalized_area_per_city",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.name}, {self.city}"


class Favorite(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="favorites",
    )
    hostel = models.ForeignKey(Hostel, on_delete=models.CASCADE, related_name="favorited_by")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "hostel"], name="unique_favorite_user_hostel"),
        ]


class ApplicationStatus(models.TextChoices):
    PENDING = "pending", "Pending Verification"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"


class HostelApplication(models.Model):
    """Hostel listing application submitted for manual physical verification.

    Submissions do NOT create user accounts, hostels, or dashboard access.
    They are reviewed by authorized staff before any provisioning occurs.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner_name = models.CharField(max_length=150)
    contact_phone = models.CharField(max_length=20)
    hostel_name = models.CharField(max_length=200)
    city = models.CharField(max_length=100, db_index=True)
    locality = models.CharField(max_length=150)
    accommodation_type = models.CharField(
        max_length=20,
        choices=AccommodationType.choices,
        default=AccommodationType.CO_LIVING,
    )
    starting_monthly_rent = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("1.00"))],
    )
    address = models.TextField()

    status = models.CharField(
        max_length=20,
        choices=ApplicationStatus.choices,
        default=ApplicationStatus.PENDING,
        db_index=True,
    )
    admin_notes = models.TextField(blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="reviewed_hostel_applications",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status", "created_at"]),
            models.Index(fields=["contact_phone"]),
        ]

    def __str__(self) -> str:
        return f"{self.hostel_name} ({self.city}) – {self.status}"
