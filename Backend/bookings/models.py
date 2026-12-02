"""Booking enquiry model."""

import secrets
import uuid
from django.conf import settings
from django.db import models
from django.db.models import Q

from hostels.models import Hostel


class BookingStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    CONFIRMED = "confirmed", "Confirmed"
    CANCELLED = "cancelled", "Cancelled"


def generate_booking_reference() -> str:
    return f"BK-{secrets.token_hex(4).upper()}"


class Booking(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference = models.CharField(max_length=16, unique=True, default=generate_booking_reference, editable=False)
    resident = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="bookings",
    )
    hostel = models.ForeignKey(
        Hostel,
        on_delete=models.CASCADE,
        related_name="bookings",
    )
    room_sharing = models.PositiveSmallIntegerField(null=True, blank=True)
    room_type = models.CharField(max_length=80)
    notes = models.TextField(blank=True)
    status = models.CharField(
        max_length=20,
        choices=BookingStatus.choices,
        default=BookingStatus.PENDING,
        db_index=True,
    )
    status_updated_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["resident", "hostel", "room_type"],
                condition=Q(status=BookingStatus.PENDING),
                name="unique_pending_booking_per_resident_hostel_roomtype",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.reference} – {self.hostel.name} ({self.status})"
