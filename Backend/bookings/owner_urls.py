"""URL routing for owner booking management."""

from django.urls import path
from bookings.views import OwnerBookingListView, OwnerBookingStatusUpdateView

urlpatterns = [
    path("", OwnerBookingListView.as_view(), name="owner-booking-list"),
    path("<uuid:id>/status/", OwnerBookingStatusUpdateView.as_view(), name="owner-booking-status"),
]
