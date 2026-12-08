"""Business services and queryset annotations for hostels, rooms, and occupancy."""

from decimal import Decimal
import re
from django.db.models import Avg, Case, Count, DecimalField, F, IntegerField, Min, OuterRef, Q, Subquery, Sum, Value, When
from django.db.models.functions import Coalesce as FuncCoalesce
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import serializers

from config.exceptions import ConflictError
from hostels.models import Floor, FoodMenu, Hostel, Room, VerificationStatus
from interactions.models import Review, ReviewStatus

SENSITIVE_HOSTEL_FIELDS = ("name", "city", "locality", "address", "accommodation_type")


def generate_unique_hostel_slug(name: str) -> str:
    base = slugify(name)[:180] or "hostel"
    candidate = base
    counter = 1
    while Hostel.objects.filter(slug=candidate).exists():
        counter += 1
        candidate = f"{base}-{counter}"
    return candidate


def ensure_weekly_food_menu(hostel: Hostel) -> list[FoodMenu]:
    existing = {entry.day_of_week: entry for entry in hostel.food_menus.all()}
    created = []
    for day_idx, _ in FoodMenu.DAYS:
        if day_idx not in existing:
            created.append(FoodMenu(hostel=hostel, day_of_week=day_idx, morning="", afternoon="", night=""))
    if created:
        FoodMenu.objects.bulk_create(created, ignore_conflicts=True)
    return list(hostel.food_menus.order_by("day_of_week"))


def annotate_hostel_queryset(queryset):
    """Annotate hostels with accurate DB-computed room, bed, rent, and review metrics without join multiplication."""
    room_agg_base = Room.objects.filter(hostel=OuterRef("pk")).values("hostel")
    floor_agg_base = Floor.objects.filter(hostel=OuterRef("pk")).values("hostel")
    review_agg_base = Review.objects.filter(
        hostel=OuterRef("pk"), status=ReviewStatus.PUBLISHED
    ).values("hostel")

    rooms_count_sq = Subquery(room_agg_base.annotate(c=Count("id")).values("c")[:1], output_field=IntegerField())
    floors_count_sq = Subquery(floor_agg_base.annotate(c=Count("id")).values("c")[:1], output_field=IntegerField())
    total_beds_sq = Subquery(room_agg_base.annotate(s=Sum("total_beds")).values("s")[:1], output_field=IntegerField())
    filled_beds_sq = Subquery(room_agg_base.annotate(s=Sum("filled_beds")).values("s")[:1], output_field=IntegerField())
    min_rent_sq = Subquery(
        room_agg_base.annotate(m=Min("monthly_rent")).values("m")[:1],
        output_field=DecimalField(max_digits=10, decimal_places=2),
    )
    avg_rating_sq = Subquery(review_agg_base.annotate(a=Avg("rating")).values("a")[:1])
    review_count_sq = Subquery(review_agg_base.annotate(c=Count("id")).values("c")[:1], output_field=IntegerField())

    return queryset.annotate(
        rooms_count=FuncCoalesce(rooms_count_sq, Value(0)),
        floors_count=FuncCoalesce(floors_count_sq, Value(0)),
        total_beds_count=FuncCoalesce(total_beds_sq, Value(0)),
        filled_beds_count=FuncCoalesce(filled_beds_sq, Value(0)),
        min_room_rent=min_rent_sq,
        avg_rating_raw=avg_rating_sq,
        published_review_count=FuncCoalesce(review_count_sq, Value(0)),
    ).annotate(
        available_beds_count=F("total_beds_count") - F("filled_beds_count"),
        effective_monthly_rent=Case(
            When(min_room_rent__isnull=False, then=F("min_room_rent")),
            default=F("starting_monthly_rent"),
            output_field=DecimalField(max_digits=10, decimal_places=2),
        ),
        effective_rating=FuncCoalesce(F("avg_rating_raw"), Value(0.0)),
    )


def apply_hostel_profile_update(hostel: Hostel, validated_data: dict) -> tuple[Hostel, bool]:
    """Update hostel profile fields and apply conservative re-verification policy if approved."""
    sensitive_changed = any(
        field in validated_data and validated_data[field] != getattr(hostel, field)
        for field in SENSITIVE_HOSTEL_FIELDS
    )

    for key, value in validated_data.items():
        setattr(hostel, key, value)

    reverification_triggered = False
    if hostel.verification_status == VerificationStatus.APPROVED and sensitive_changed:
        hostel.verification_status = VerificationStatus.PENDING
        hostel.verified_at = None
        hostel.verified_by = None
        hostel.rejection_reason = ""
        reverification_triggered = True

    hostel.save()
    return hostel, reverification_triggered


def update_room_occupancy(hostel: Hostel, room_id, *, delta: int | None = None, filled_beds: int | None = None) -> Room:
    """Atomically update room filled_beds using conditional SQLite-compatible updates."""
    if delta is None and filled_beds is None:
        raise serializers.ValidationError({"non_field_errors": ["Provide either delta or filled_beds."]})

    now = timezone.now()
    if delta is not None:
        if delta == 0:
            room = Room.objects.select_related("floor").filter(id=room_id, hostel=hostel).first()
            if room is None:
                raise serializers.ValidationError({"room": ["Room not found in your hostel."]})
            return room

        bounds_filter = (
            Q(filled_beds__gte=-delta)
            if delta < 0
            else Q(filled_beds__lte=F("total_beds") - delta)
        )
        updated = (
            Room.objects.filter(id=room_id, hostel=hostel)
            .filter(bounds_filter)
            .update(filled_beds=F("filled_beds") + delta, updated_at=now)
        )
        if updated == 0:
            room = Room.objects.filter(id=room_id, hostel=hostel).first()
            if room is None:
                raise serializers.ValidationError({"room": ["Room not found in your hostel."]})
            if room.filled_beds + delta < 0:
                raise ConflictError("Occupied beds cannot be negative.")
            raise ConflictError("Occupied beds cannot exceed total room capacity.")
    else:
        if filled_beds < 0:
            if not Room.objects.filter(id=room_id, hostel=hostel).exists():
                raise serializers.ValidationError({"room": ["Room not found in your hostel."]})
            raise ConflictError("Occupied beds cannot be negative.")
        updated = Room.objects.filter(
            id=room_id,
            hostel=hostel,
            total_beds__gte=filled_beds,
        ).update(filled_beds=filled_beds, updated_at=now)
        if updated == 0:
            room = Room.objects.filter(id=room_id, hostel=hostel).first()
            if room is None:
                raise serializers.ValidationError({"room": ["Room not found in your hostel."]})
            raise ConflictError("Occupied beds cannot exceed total room capacity.")

    return Room.objects.select_related("floor").get(id=room_id, hostel=hostel)


def build_room_listings_summary(rooms) -> list[dict]:
    """Group rooms by sharing capacity without misrepresenting differing rents or availability."""
    grouped: dict[int, list[Room]] = {}
    for room in rooms:
        grouped.setdefault(room.sharing, []).append(room)

    listings = []
    for sharing in sorted(grouped.keys()):
        group = grouped[sharing]
        available = sum(r.available_beds for r in group)
        rents = [r.monthly_rent for r in group]
        min_rent = min(rents)
        max_rent = max(rents)
        features = []
        seen = set()
        for r in group:
            for feat in r.features or []:
                if feat not in seen:
                    seen.add(feat)
                    features.append(feat)
        title = "Twin sharing" if sharing == 2 else ("Single room" if sharing == 1 else f"{sharing} sharing")
        listings.append(
            {
                "id": f"sharing-{sharing}",
                "title": title,
                "sharing": sharing,
                "rent": str(min_rent),
                "max_rent": str(max_rent),
                "available": available,
                "room_count": len(group),
                "features": features[:6],
            }
        )
    return listings
