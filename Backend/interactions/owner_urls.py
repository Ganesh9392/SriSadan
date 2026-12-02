"""URL routing for owner reviews and weekly updates."""

from django.urls import path
from interactions.views import (
    OwnerReviewListView,
    OwnerReviewReplyView,
    OwnerWeeklyUpdateListCreateView,
)

urlpatterns = [
    path("reviews/", OwnerReviewListView.as_view(), name="owner-reviews"),
    path("reviews/<uuid:id>/reply/", OwnerReviewReplyView.as_view(), name="owner-review-reply"),
    path("updates/", OwnerWeeklyUpdateListCreateView.as_view(), name="owner-updates"),
]
