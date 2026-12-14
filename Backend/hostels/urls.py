"""URL routing for public hostel discovery and favorites."""

from django.urls import path
from hostels.views import (
    FacilitiesCatalogView,
    FavoriteDeleteView,
    FavoriteListCreateView,
    FeaturedHostelListView,
    HostelAreasView,
    HostelApplicationCreateView,
    HostelApplyView,
    HostelCitiesView,
    HostelDetailView,
    HostelFacilitiesPublicView,
    HostelFoodMenuPublicView,
    HostelPhotosPublicView,
    HostelRoomsPublicView,
    ProtectedHostelMediaView,
    PublicHostelListView,
)

urlpatterns = [
    path("hostels/", PublicHostelListView.as_view(), name="hostel-list"),
    path("hostels/featured/", FeaturedHostelListView.as_view(), name="hostel-featured"),
    path("hostels/cities/", HostelCitiesView.as_view(), name="hostel-cities"),
    path("hostels/areas/", HostelAreasView.as_view(), name="hostel-areas"),
    path("hostels/facilities-catalog/", FacilitiesCatalogView.as_view(), name="facilities-catalog"),
    path("hostels/apply/", HostelApplyView.as_view(), name="hostel-apply"),
    path("hostels/application/", HostelApplicationCreateView.as_view(), name="hostel-application"),
    path("hostels/media/<path:file_path>", ProtectedHostelMediaView.as_view(), name="hostel-media"),
    path("hostels/<str:id>/", HostelDetailView.as_view(), name="hostel-detail"),
    path("hostels/<str:id>/rooms/", HostelRoomsPublicView.as_view(), name="hostel-rooms"),
    path("hostels/<str:id>/facilities/", HostelFacilitiesPublicView.as_view(), name="hostel-facilities"),
    path("hostels/<str:id>/food-menu/", HostelFoodMenuPublicView.as_view(), name="hostel-food-menu"),
    path("hostels/<str:id>/photos/", HostelPhotosPublicView.as_view(), name="hostel-photos"),
    path("favorites/", FavoriteListCreateView.as_view(), name="favorite-list-create"),
    path("favorites/<uuid:hostel_id>/", FavoriteDeleteView.as_view(), name="favorite-delete"),
]
