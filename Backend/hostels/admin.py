"""Django Admin configuration for hostels and physical verification workflows."""

from django.contrib import admin
from django.utils import timezone

from hostels.models import Area, ApplicationStatus, Facility, Favorite, Floor, FoodMenu, Hostel, HostelApplication, HostelPhoto, Room, VerificationStatus


@admin.register(Facility)
class FacilityAdmin(admin.ModelAdmin):
    list_display = ("title", "slug", "icon", "display_order")
    search_fields = ("title", "slug")
    ordering = ("display_order", "title")


@admin.register(Hostel)
class HostelAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "city",
        "locality",
        "accommodation_type",
        "verification_status",
        "is_active",
        "owner",
        "verified_at",
        "created_at",
    )
    list_filter = ("verification_status", "is_active", "accommodation_type", "city")
    search_fields = ("name", "city", "locality", "owner__email", "owner_contact_name", "contact_phone")
    raw_id_fields = ("owner", "verified_by")
    readonly_fields = ("id", "created_at", "updated_at", "verified_at", "verified_by")
    filter_horizontal = ("facilities",)
    actions = ("approve_hostels", "reject_hostels", "suspend_hostels")

    @admin.action(description="Approve selected hostels (physical verification complete)")
    def approve_hostels(self, request, queryset):
        now = timezone.now()
        updated = queryset.update(
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
            verified_at=now,
            verified_by=request.user,
            rejection_reason="",
        )
        self.message_user(request, f"{updated} hostel(s) approved and published.")

    @admin.action(description="Reject selected hostels")
    def reject_hostels(self, request, queryset):
        updated = queryset.update(
            verification_status=VerificationStatus.REJECTED,
            verified_at=None,
            verified_by=request.user,
        )
        self.message_user(request, f"{updated} hostel(s) marked as rejected.")

    @admin.action(description="Suspend selected hostels")
    def suspend_hostels(self, request, queryset):
        updated = queryset.update(
            verification_status=VerificationStatus.SUSPENDED,
            is_active=False,
        )
        self.message_user(request, f"{updated} hostel(s) suspended.")

    def save_model(self, request, obj, form, change):
        if "verification_status" in form.changed_data:
            if obj.verification_status == VerificationStatus.APPROVED:
                obj.verified_at = timezone.now()
                obj.verified_by = request.user
                obj.rejection_reason = ""
            elif obj.verification_status in (VerificationStatus.REJECTED, VerificationStatus.PENDING):
                obj.verified_at = None
                obj.verified_by = request.user if obj.verification_status == VerificationStatus.REJECTED else None
        super().save_model(request, obj, form, change)


@admin.register(Floor)
class FloorAdmin(admin.ModelAdmin):
    list_display = ("hostel", "number", "label")
    list_filter = ("number",)
    search_fields = ("hostel__name",)
    raw_id_fields = ("hostel",)


@admin.register(Room)
class RoomAdmin(admin.ModelAdmin):
    list_display = ("room_number", "hostel", "floor", "sharing", "total_beds", "filled_beds", "monthly_rent")
    list_filter = ("sharing",)
    search_fields = ("room_number", "hostel__name")
    raw_id_fields = ("hostel", "floor")


@admin.register(FoodMenu)
class FoodMenuAdmin(admin.ModelAdmin):
    list_display = ("hostel", "day_of_week", "morning", "afternoon", "night", "updated_at")
    list_filter = ("day_of_week",)
    search_fields = ("hostel__name",)
    raw_id_fields = ("hostel",)


@admin.register(HostelPhoto)
class HostelPhotoAdmin(admin.ModelAdmin):
    list_display = ("title", "hostel", "category", "created_at")
    list_filter = ("category",)
    search_fields = ("title", "hostel__name")
    raw_id_fields = ("hostel",)


@admin.register(Favorite)
class FavoriteAdmin(admin.ModelAdmin):
    list_display = ("user", "hostel", "created_at")
    search_fields = ("user__email", "hostel__name")
    raw_id_fields = ("user", "hostel")


@admin.register(Area)
class AreaAdmin(admin.ModelAdmin):
    list_display = ("name", "city", "created_at")
    list_filter = ("city",)
    search_fields = ("name", "city")


@admin.register(HostelApplication)
class HostelApplicationAdmin(admin.ModelAdmin):
    list_display = (
        "hostel_name",
        "owner_name",
        "contact_phone",
        "city",
        "locality",
        "accommodation_type",
        "status",
        "created_at",
    )
    list_filter = ("status", "accommodation_type", "city", "created_at")
    search_fields = ("hostel_name", "owner_name", "contact_phone", "city", "locality")
    raw_id_fields = ("reviewed_by",)
    readonly_fields = ("id", "created_at", "updated_at", "reviewed_at", "reviewed_by")
    actions = ("approve_applications", "reject_applications")

    @admin.action(description="Approve selected applications")
    def approve_applications(self, request, queryset):
        now = timezone.now()
        updated = queryset.filter(status=ApplicationStatus.PENDING).update(
            status=ApplicationStatus.APPROVED,
            reviewed_at=now,
            reviewed_by=request.user,
        )
        self.message_user(request, f"{updated} application(s) approved.")

    @admin.action(description="Reject selected applications")
    def reject_applications(self, request, queryset):
        now = timezone.now()
        updated = queryset.filter(status=ApplicationStatus.PENDING).update(
            status=ApplicationStatus.REJECTED,
            reviewed_at=now,
            reviewed_by=request.user,
        )
        self.message_user(request, f"{updated} application(s) rejected.")

    def save_model(self, request, obj, form, change):
        if change and "status" in form.changed_data:
            if obj.status in (ApplicationStatus.APPROVED, ApplicationStatus.REJECTED):
                obj.reviewed_at = timezone.now()
                obj.reviewed_by = request.user
        super().save_model(request, obj, form, change)
