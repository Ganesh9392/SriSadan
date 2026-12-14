"""URL routing for resident booking endpoints."""

from django.urls import path
from bookings.views import (
    ResidentBookingCreateView,
    ResidentMyBookingDetailView,
    ResidentMyBookingListView,
    VisitorBookingCreateView,
)

urlpatterns = [
    path("", ResidentBookingCreateView.as_view(), name="booking-create"),
    path("visitor/", VisitorBookingCreateView.as_view(), name="visitor-booking-create"),
    path("my/", ResidentMyBookingListView.as_view(), name="booking-my-list"),
    path("my/<uuid:id>/", ResidentMyBookingDetailView.as_view(), name="booking-my-detail"),
]
