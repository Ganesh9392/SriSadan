"""Root URL configuration for SRI SADAN backend."""

from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from config.health import health_view, ready_view

admin.site.site_header = "SRI SADAN Administration"
admin.site.site_title = "SRI SADAN Admin"
admin.site.index_title = "Platform Management & Physical Verification"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/health/", health_view, name="health"),
    path("api/v1/ready/", ready_view, name="ready"),
    path("api/v1/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/v1/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/v1/auth/", include("users.urls")),
    path("api/v1/bookings/", include("bookings.urls")),
    path("api/v1/owner/bookings/", include("bookings.owner_urls")),
    path("api/v1/owner/", include("interactions.owner_urls")),
    path("api/v1/owner/", include("hostels.owner_urls")),
    path("api/v1/", include("interactions.urls")),
    path("api/v1/", include("hostels.urls")),
]
