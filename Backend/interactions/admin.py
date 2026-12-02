"""Django Admin configuration for reviews, weekly updates, and contact enquiries."""

from django.contrib import admin
from interactions.models import ContactInquiry, Review, ReviewStatus, WeeklyUpdate


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ("hostel", "resident", "rating", "status", "created_at", "owner_replied_at")
    list_filter = ("status", "rating", "created_at")
    search_fields = ("hostel__name", "resident__full_name", "resident__email", "comment")
    raw_id_fields = ("hostel", "resident")
    readonly_fields = ("id", "created_at", "updated_at", "owner_replied_at")
    actions = ("publish_reviews", "hide_reviews")

    @admin.action(description="Publish selected reviews")
    def publish_reviews(self, request, queryset):
        updated = queryset.update(status=ReviewStatus.PUBLISHED)
        self.message_user(request, f"{updated} review(s) published.")

    @admin.action(description="Hide selected reviews")
    def hide_reviews(self, request, queryset):
        updated = queryset.update(status=ReviewStatus.HIDDEN)
        self.message_user(request, f"{updated} review(s) hidden.")


@admin.register(WeeklyUpdate)
class WeeklyUpdateAdmin(admin.ModelAdmin):
    list_display = ("hostel", "author", "message", "created_at")
    search_fields = ("hostel__name", "message")
    raw_id_fields = ("hostel", "author")
    readonly_fields = ("id", "created_at")


@admin.register(ContactInquiry)
class ContactInquiryAdmin(admin.ModelAdmin):
    list_display = ("name", "email", "phone", "kind", "status", "created_at")
    list_filter = ("kind", "status", "created_at")
    search_fields = ("name", "email", "phone", "message")
    readonly_fields = ("id", "created_at", "updated_at")
