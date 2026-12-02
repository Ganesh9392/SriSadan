"""URL routing for public reviews and contact enquiries."""

from django.urls import path
from interactions.views import ContactInquiryCreateView, HostelReviewsPublicView

urlpatterns = [
    path("hostels/<str:id>/reviews/", HostelReviewsPublicView.as_view(), name="hostel-reviews"),
    path("contact/", ContactInquiryCreateView.as_view(), name="contact-inquiry"),
]
