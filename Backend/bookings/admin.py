"""Django Admin configuration for bookings."""

from django.contrib import admin
from bookings.models import Booking


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ("reference", "hostel", "resident", "room_type", "status", "created_at", "status_updated_at")
    list_filter = ("status", "created_at")
    search_fields = ("reference", "hostel__name", "resident__email", "resident__full_name")
    raw_id_fields = ("hostel", "resident")
    readonly_fields = ("id", "reference", "created_at", "updated_at", "status_updated_at")
