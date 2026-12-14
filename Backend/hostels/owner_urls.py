"""URL routing for owner hostel management endpoints."""

from django.urls import path
from hostels.views import (
    HostelApplicationListView,
    HostelApplicationReviewView,
    OwnerCoverImageView,
    OwnerDashboardView,
    OwnerFacilitiesView,
    OwnerFloorDetailView,
    OwnerFloorListCreateView,
    OwnerFoodMenuView,
    OwnerPhotoDeleteView,
    OwnerPhotoListCreateView,
    OwnerPreviewView,
    OwnerProfileView,
    OwnerReportsExportView,
    OwnerReportsView,
    OwnerRoomDetailView,
    OwnerRoomListCreateView,
    OwnerRoomOccupancyView,
    OwnerSettingsView,
)

urlpatterns = [
    path("dashboard/", OwnerDashboardView.as_view(), name="owner-dashboard"),
    path("profile/", OwnerProfileView.as_view(), name="owner-profile"),
    path("profile/cover-image/", OwnerCoverImageView.as_view(), name="owner-cover-image"),
    path("applications/", HostelApplicationListView.as_view(), name="owner-applications"),
    path(
        "applications/<uuid:id>/review/",
        HostelApplicationReviewView.as_view(),
        name="owner-application-review",
    ),
    path("floors/", OwnerFloorListCreateView.as_view(), name="owner-floors"),
    path("floors/<uuid:id>/", OwnerFloorDetailView.as_view(), name="owner-floor-detail"),
    path("rooms/", OwnerRoomListCreateView.as_view(), name="owner-rooms"),
    path("rooms/<uuid:id>/", OwnerRoomDetailView.as_view(), name="owner-room-detail"),
    path("rooms/<uuid:id>/occupancy/", OwnerRoomOccupancyView.as_view(), name="owner-room-occupancy"),
    path("facilities/", OwnerFacilitiesView.as_view(), name="owner-facilities"),
    path("food-menu/", OwnerFoodMenuView.as_view(), name="owner-food-menu"),
    path("photos/", OwnerPhotoListCreateView.as_view(), name="owner-photos"),
    path("photos/<uuid:id>/", OwnerPhotoDeleteView.as_view(), name="owner-photo-delete"),
    path("reports/", OwnerReportsView.as_view(), name="owner-reports"),
    path("reports/export/", OwnerReportsExportView.as_view(), name="owner-reports-export"),
    path("settings/", OwnerSettingsView.as_view(), name="owner-settings"),
    path("preview/", OwnerPreviewView.as_view(), name="owner-preview"),
]
