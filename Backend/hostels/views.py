"""Public discovery, favorites, media delivery, and owner workspace views."""

import csv
import mimetypes
from pathlib import Path
import uuid
from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Count, ProtectedError
from django.http import FileResponse, Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework import generics, status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication

from bookings.models import Booking, BookingStatus
from config.exceptions import ConflictError
from hostels.filters import PublicHostelFilter
from hostels.image_utils import verify_media_signature
from hostels.models import (
    Area,
    ApplicationStatus,
    Facility,
    Favorite,
    Floor,
    FoodMenu,
    Hostel,
    HostelApplication,
    HostelPhoto,
    Room,
    StayDuration,
    VerificationStatus,
)
from hostels.serializers import (
    CoverImageUploadSerializer,
    FacilitySerializer,
    FavoriteCreateSerializer,
    FloorSerializer,
    FoodMenuDaySerializer,
    HostelApplySerializer,
    HostelApplicationCreateSerializer,
    HostelApplicationReviewSerializer,
    HostelApplicationSerializer,
    HostelDetailSerializer,
    HostelPhotoSerializer,
    HostelPhotoUploadSerializer,
    HostelSummarySerializer,
    OwnerFacilitiesUpdateSerializer,
    OwnerFoodMenuUpdateSerializer,
    OwnerHostelProfileSerializer,
    RoomOccupancyUpdateSerializer,
    RoomSerializer,
)
from hostels.services import (
    annotate_hostel_queryset,
    apply_hostel_profile_update,
    build_room_listings_summary,
    ensure_weekly_food_menu,
    generate_unique_hostel_slug,
    normalize_location_key,
    normalize_location_text,
    register_area_for_hostel,
    update_room_occupancy,
)
from interactions.models import WeeklyUpdate
from users.permissions import IsEmailVerified, IsOwner


def _public_hostels_queryset():
    base = (
        Hostel.objects.filter(
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
        )
        .prefetch_related("facilities", "photos")
    )
    return annotate_hostel_queryset(base)


def _get_public_hostel_or_404(identifier: str) -> Hostel:
    qs = _public_hostels_queryset()
    try:
        parsed = uuid.UUID(str(identifier))
        hostel = qs.filter(id=parsed).first()
    except ValueError:
        hostel = qs.filter(slug=identifier).first()
    if hostel is None:
        raise NotFound("Verified hostel not found.")
    return hostel


def _get_owner_hostel_or_404(user) -> Hostel:
    hostel = (
        annotate_hostel_queryset(Hostel.objects.filter(owner=user).prefetch_related("facilities", "photos"))
        .order_by("created_at")
        .first()
    )
    if hostel is None:
        raise NotFound(detail="No hostel has been submitted for your account yet.", code="hostel_not_found")
    return hostel


def _safe_csv_cell(value) -> str:
    text = str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + text
    return text


class PublicHostelListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = HostelSummarySerializer
    filterset_class = PublicHostelFilter

    def get_queryset(self):
        qs = _public_hostels_queryset()
        ordering = self.request.query_params.get("ordering", "-rating")
        mapping = {
            "rating": ("effective_rating", "-created_at", "id"),
            "-rating": ("-effective_rating", "-published_review_count", "id"),
            "monthly_rent": ("effective_monthly_rent", "-effective_rating", "id"),
            "-monthly_rent": ("-effective_monthly_rent", "-effective_rating", "id"),
        }
        order_fields = mapping.get(ordering, ("-effective_rating", "-published_review_count", "id"))
        return qs.order_by(*order_fields)


class FeaturedHostelListView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses={200: HostelSummarySerializer(many=True)})
    def get(self, request):
        qs = _public_hostels_queryset().order_by("-effective_rating", "-published_review_count", "id")[:3]
        serializer = HostelSummarySerializer(qs, many=True, context={"request": request})
        return Response({"results": serializer.data}, status=status.HTTP_200_OK)


class HostelCitiesView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        scope = request.query_params.get("scope", "public")
        seen: dict[str, str] = {}

        if scope == "owner":
            for city in Area.objects.values_list("city", flat=True).distinct().order_by("city"):
                clean = normalize_location_text(city)
                if clean:
                    seen.setdefault(clean.casefold(), clean)
            hostel_cities = Hostel.objects.values_list("city", flat=True).distinct().order_by("city")
        else:
            hostel_cities = (
                Hostel.objects.filter(
                    verification_status=VerificationStatus.APPROVED,
                    is_active=True,
                )
                .values_list("city", flat=True)
                .distinct()
                .order_by("city")
            )

        for city in hostel_cities:
            clean = normalize_location_text(city)
            if clean:
                seen.setdefault(clean.casefold(), clean)

        cities = sorted(seen.values(), key=lambda c: c.casefold())
        return Response({"cities": cities}, status=status.HTTP_200_OK)


class HostelAreasView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        raw_city = request.query_params.get("city", "")
        clean_city = normalize_location_text(raw_city)
        scope = request.query_params.get("scope", "public")

        if not clean_city:
            return Response({"city": "", "areas": []}, status=status.HTTP_200_OK)

        norm_city = normalize_location_key(clean_city)
        seen: dict[str, str] = {}

        for area_name in (
            Area.objects.filter(normalized_city=norm_city)
            .values_list("name", flat=True)
            .order_by("name")
        ):
            clean_area = normalize_location_text(area_name)
            if clean_area:
                seen.setdefault(clean_area.casefold(), clean_area)

        hostel_qs = Hostel.objects.filter(city__iexact=clean_city)
        if scope != "owner":
            hostel_qs = hostel_qs.filter(
                verification_status=VerificationStatus.APPROVED,
                is_active=True,
            )

        for loc in hostel_qs.values_list("locality", flat=True).distinct():
            clean_area = normalize_location_text(loc)
            if clean_area:
                seen.setdefault(clean_area.casefold(), clean_area)

        areas = sorted(seen.values(), key=lambda a: a.casefold())
        return Response({"city": clean_city, "areas": areas}, status=status.HTTP_200_OK)


class FacilitiesCatalogView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses={200: FacilitySerializer(many=True)})
    def get(self, request):
        facilities = Facility.objects.all().order_by("display_order", "title")
        return Response({"results": FacilitySerializer(facilities, many=True).data}, status=status.HTTP_200_OK)


class HostelDetailView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses={200: HostelDetailSerializer})
    def get(self, request, id: str):
        hostel = _get_public_hostel_or_404(id)
        return Response(HostelDetailSerializer(hostel, context={"request": request}).data, status=status.HTTP_200_OK)


class HostelRoomsPublicView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request, id: str):
        hostel = _get_public_hostel_or_404(id)
        rooms_qs = Room.objects.filter(hostel=hostel).select_related("floor").order_by("floor__number", "room_number")
        sharing_param = request.query_params.get("sharing")
        if sharing_param and sharing_param.isdigit():
            rooms_qs = rooms_qs.filter(sharing=int(sharing_param))
        rooms = list(rooms_qs)
        stay_duration = request.query_params.get("stay_duration", StayDuration.MONTHLY.value)
        if stay_duration not in (StayDuration.MONTHLY.value, StayDuration.SHORT.value):
            stay_duration = StayDuration.MONTHLY.value
        summaries = build_room_listings_summary(rooms, stay_duration=stay_duration)
        monthly_summaries = build_room_listings_summary(rooms, stay_duration=StayDuration.MONTHLY.value)
        short_stay_summaries = build_room_listings_summary(rooms, stay_duration=StayDuration.SHORT.value)
        serialized_rooms = RoomSerializer(rooms, many=True, context={"request": request, "hostel": hostel}).data
        return Response(
            {
                "results": summaries,
                "monthly_results": monthly_summaries,
                "short_stay_results": short_stay_summaries,
                "rooms": serialized_rooms,
            },
            status=status.HTTP_200_OK,
        )


class HostelFacilitiesPublicView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses={200: FacilitySerializer(many=True)})
    def get(self, request, id: str):
        hostel = _get_public_hostel_or_404(id)
        facilities = hostel.facilities.all().order_by("display_order", "title")
        return Response({"results": FacilitySerializer(facilities, many=True).data}, status=status.HTTP_200_OK)


class HostelFoodMenuPublicView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request, id: str):
        hostel = _get_public_hostel_or_404(id)
        menu = ensure_weekly_food_menu(hostel)
        return Response(
            {
                "food_note": hostel.food_note,
                "meal_timings": hostel.meal_timings,
                "menu": FoodMenuDaySerializer(menu, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class HostelPhotosPublicView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses={200: HostelPhotoSerializer(many=True)})
    def get(self, request, id: str):
        hostel = _get_public_hostel_or_404(id)
        photos = HostelPhoto.objects.filter(hostel=hostel).order_by("-created_at")
        category = request.query_params.get("category")
        if category and category != "All":
            if category == "Hall / Common Area":
                photos = photos.filter(category__in=["Hall / Common Area", "Hall"])
            elif category == "Terrace / Other Areas":
                photos = photos.filter(category__in=["Terrace / Other Areas", "Others"])
            else:
                photos = photos.filter(category=category)
        return Response(
            {"results": HostelPhotoSerializer(photos, many=True, context={"request": request}).data},
            status=status.HTTP_200_OK,
        )


class HostelApplyView(APIView):
    permission_classes = [IsAuthenticated, IsOwner, IsEmailVerified]

    @extend_schema(request=HostelApplySerializer, responses={201: OwnerHostelProfileSerializer})
    @transaction.atomic
    def post(self, request):
        if Hostel.objects.filter(owner=request.user).exists():
            raise ConflictError("Your account already has a hostel workspace.")

        serializer = HostelApplySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        canonical_city, canonical_locality = register_area_for_hostel(data["city"], data["locality"])

        hostel = Hostel.objects.create(
            owner=request.user,
            owner_contact_name=data["owner_contact_name"].strip(),
            contact_phone=data["contact_phone"],
            contact_email=request.user.email,
            name=data["name"],
            slug=generate_unique_hostel_slug(data["name"]),
            city=canonical_city,
            locality=canonical_locality,
            accommodation_type=data["accommodation_type"],
            starting_monthly_rent=data["starting_monthly_rent"],
            address=data["address"].strip(),
            verification_status=VerificationStatus.PENDING,
            is_active=True,
        )
        ensure_weekly_food_menu(hostel)
        annotated = _get_owner_hostel_or_404(request.user)
        return Response(
            OwnerHostelProfileSerializer(annotated, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class HostelApplicationCreateView(APIView):
    """Public endpoint to submit a hostel listing application for manual verification.

    Does not create a user account, hostel record, or dashboard access.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        request=HostelApplicationCreateSerializer,
        responses={201: HostelApplicationSerializer},
    )
    def post(self, request):
        serializer = HostelApplicationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        application = serializer.save()
        return Response(
            HostelApplicationSerializer(application, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class HostelApplicationListView(generics.ListAPIView):
    """List all hostel listing applications (staff/admin only)."""

    permission_classes = [IsAdminUser]
    serializer_class = HostelApplicationSerializer
    queryset = HostelApplication.objects.all().order_by("-created_at")


class HostelApplicationReviewView(APIView):
    """Approve or reject a hostel listing application (staff/admin only)."""

    permission_classes = [IsAdminUser]

    @extend_schema(
        request=HostelApplicationReviewSerializer,
        responses={200: HostelApplicationSerializer},
    )
    def patch(self, request, id: str):
        application = get_object_or_404(HostelApplication, id=id)
        serializer = HostelApplicationReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        application.status = data["status"]
        application.admin_notes = data.get("admin_notes", "") or ""
        application.reviewed_at = timezone.now()
        application.reviewed_by = request.user
        application.save(update_fields=["status", "admin_notes", "reviewed_at", "reviewed_by", "updated_at"])

        return Response(
            HostelApplicationSerializer(application, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )


class ProtectedHostelMediaView(APIView):
    """Serve hostel media files only when approved or authorized for owner/admin."""

    permission_classes = [AllowAny]
    throttle_classes = []

    @extend_schema(responses={200: OpenApiTypes.BINARY})
    def get(self, request, file_path: str):
        if not file_path.startswith("hostels/"):
            raise Http404("Media not found.")

        parts = file_path.split("/")
        if len(parts) < 3:
            raise Http404("Media not found.")

        try:
            hostel_id = uuid.UUID(parts[1])
        except ValueError:
            raise Http404("Media not found.")

        hostel = Hostel.objects.filter(id=hostel_id).first()
        if hostel is None:
            raise Http404("Media not found.")

        is_public = hostel.verification_status == VerificationStatus.APPROVED and hostel.is_active
        if not is_public:
            authorized = False
            token = request.query_params.get("token", "")
            if token and verify_media_signature(file_path, token):
                authorized = True
            elif request.user and request.user.is_authenticated and (request.user.is_staff or hostel.owner_id == request.user.id):
                authorized = True
            else:
                auth = JWTAuthentication()
                try:
                    auth_result = auth.authenticate(request)
                except Exception:
                    auth_result = None
                if auth_result is not None:
                    jwt_user, _ = auth_result
                    if jwt_user.is_staff or hostel.owner_id == jwt_user.id:
                        authorized = True

            if not authorized:
                raise PermissionDenied("You do not have permission to view unpublished hostel media.")

        root = Path(settings.PRIVATE_MEDIA_ROOT).resolve()
        target = (root / file_path).resolve()
        if not target.is_relative_to(root) or not target.is_file():
            raise Http404("Media file not found.")

        content_type, _ = mimetypes.guess_type(str(target))
        response = HttpResponse(target.read_bytes(), content_type=content_type or "application/octet-stream")
        response["Cache-Control"] = "public, max-age=3600" if is_public else "private, no-store"
        return response


# ---------------------------------------------------------------------------
# Favorites
# ---------------------------------------------------------------------------

class FavoriteListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        fav_hostel_ids = list(Favorite.objects.filter(user=request.user).values_list("hostel_id", flat=True))
        hostels = _public_hostels_queryset().filter(id__in=fav_hostel_ids)
        serializer = HostelSummarySerializer(hostels, many=True, context={"request": request})
        return Response(
            {
                "hostel_ids": [str(item["id"]) for item in serializer.data],
                "results": serializer.data,
            },
            status=status.HTTP_200_OK,
        )

    @extend_schema(request=FavoriteCreateSerializer, responses={201: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = FavoriteCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        hostel_id = serializer.validated_data["hostel_id"]
        _, created = Favorite.objects.get_or_create(user=request.user, hostel_id=hostel_id)
        return Response(
            {"hostel_id": str(hostel_id), "saved": True},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class FavoriteDeleteView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={204: None})
    def delete(self, request, hostel_id: uuid.UUID):
        Favorite.objects.filter(user=request.user, hostel_id=hostel_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Owner Workspace
# ---------------------------------------------------------------------------

class OwnerDashboardView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        rooms = list(Room.objects.filter(hostel=hostel).select_related("floor").order_by("floor__number", "room_number"))
        floors_count = Floor.objects.filter(hostel=hostel).count()
        total_rooms = len(rooms)
        total_beds = sum(r.total_beds for r in rooms)
        filled_beds = sum(r.filled_beds for r in rooms)
        available_beds = total_beds - filled_beds
        occupancy_percentage = round((filled_beds / total_beds) * 100) if total_beds > 0 else 0

        # Business timezone (Asia/Kolkata)
        local_today = timezone.localtime(timezone.now())
        weekday_idx = local_today.weekday()
        menu_items = ensure_weekly_food_menu(hostel)
        todays_menu_obj = next((m for m in menu_items if m.day_of_week == weekday_idx), None)

        recent_updates = list(
            WeeklyUpdate.objects.filter(hostel=hostel).order_by("-created_at")[:3]
        )
        recent_bookings = list(
            Booking.objects.filter(hostel=hostel).select_related("resident").order_by("-created_at")[:4]
        )
        pending_bookings_count = Booking.objects.filter(hostel=hostel, status=BookingStatus.PENDING).count()

        return Response(
            {
                "hostel": OwnerHostelProfileSerializer(hostel, context={"request": request}).data,
                "stats": {
                    "total_rooms": total_rooms,
                    "total_floors": floors_count,
                    "total_beds": total_beds,
                    "filled_beds": filled_beds,
                    "available_beds": available_beds,
                    "occupancy_percentage": occupancy_percentage,
                    "pending_bookings_count": pending_bookings_count,
                },
                "room_summaries": RoomSerializer(
                    rooms[:5],
                    many=True,
                    context={"request": request, "hostel": hostel, "owner_preview": True},
                ).data,
                "todays_menu": FoodMenuDaySerializer(todays_menu_obj).data if todays_menu_obj else None,
                "recent_updates": [
                    {
                        "id": str(u.id),
                        "message": u.message,
                        "created_at": u.created_at.isoformat(),
                    }
                    for u in recent_updates
                ],
                "recent_bookings": [
                    {
                        "id": str(b.id),
                        "reference": b.reference,
                        "guest_name": b.resident.full_name,
                        "hostel_name": hostel.name,
                        "room_type": b.room_type,
                        "stay_duration": b.stay_duration,
                        "check_in_date": b.check_in_date.isoformat() if b.check_in_date else None,
                        "check_out_date": b.check_out_date.isoformat() if b.check_out_date else None,
                        "billable_days": b.billable_days,
                        "daily_rate": f"{b.daily_rate:.2f}" if b.daily_rate is not None else None,
                        "monthly_rate": f"{b.monthly_rate:.2f}" if b.monthly_rate is not None else None,
                        "estimated_total": f"{b.estimated_total:.2f}" if b.estimated_total is not None else None,
                        "status": b.status,
                        "created_at": b.created_at.isoformat(),
                    }
                    for b in recent_bookings
                ],
            },
            status=status.HTTP_200_OK,
        )


class OwnerProfileView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(responses={200: OwnerHostelProfileSerializer})
    def get(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        return Response(
            OwnerHostelProfileSerializer(hostel, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )

    @extend_schema(request=OwnerHostelProfileSerializer, responses={200: OwnerHostelProfileSerializer})
    def patch(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        serializer = OwnerHostelProfileSerializer(hostel, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        updated_hostel, reverification_triggered = apply_hostel_profile_update(hostel, serializer.validated_data)
        refreshed = _get_owner_hostel_or_404(request.user)
        payload = OwnerHostelProfileSerializer(refreshed, context={"request": request}).data
        payload["reverification_triggered"] = reverification_triggered
        return Response(payload, status=status.HTTP_200_OK)


class OwnerCoverImageView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(request=CoverImageUploadSerializer, responses={200: OwnerHostelProfileSerializer})
    def post(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        serializer = CoverImageUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        clean_file = serializer.validated_data["cover_image"]

        old_name = hostel.cover_image.name if hostel.cover_image else None
        storage = hostel.cover_image.storage
        hostel.cover_image.save(clean_file.name, clean_file, save=True)
        if old_name and old_name != hostel.cover_image.name:
            storage.delete(old_name)

        refreshed = _get_owner_hostel_or_404(request.user)
        return Response(
            OwnerHostelProfileSerializer(refreshed, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )


class OwnerFloorListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(operation_id="owner_floors_list", responses={200: FloorSerializer(many=True)})
    def get(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        floors = Floor.objects.filter(hostel=hostel).annotate(room_count=Count("rooms")).order_by("number")
        return Response({"results": FloorSerializer(floors, many=True).data}, status=status.HTTP_200_OK)

    @extend_schema(request=FloorSerializer, responses={201: FloorSerializer})
    def post(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        serializer = FloorSerializer(data=request.data, context={"hostel": hostel})
        serializer.is_valid(raise_exception=True)
        floor = Floor.objects.create(hostel=hostel, **serializer.validated_data)
        return Response(FloorSerializer(floor).data, status=status.HTTP_201_CREATED)


class OwnerFloorDetailView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    def get_object(self, request, id: uuid.UUID) -> tuple[Hostel, Floor]:
        hostel = _get_owner_hostel_or_404(request.user)
        floor = Floor.objects.filter(id=id, hostel=hostel).annotate(room_count=Count("rooms")).first()
        if floor is None:
            raise NotFound("Floor not found.")
        return hostel, floor

    @extend_schema(operation_id="owner_floors_retrieve", responses={200: FloorSerializer})
    def get(self, request, id: uuid.UUID):
        _, floor = self.get_object(request, id)
        return Response(FloorSerializer(floor).data, status=status.HTTP_200_OK)

    @extend_schema(request=FloorSerializer, responses={200: FloorSerializer})
    def patch(self, request, id: uuid.UUID):
        hostel, floor = self.get_object(request, id)
        serializer = FloorSerializer(floor, data=request.data, partial=True, context={"hostel": hostel})
        serializer.is_valid(raise_exception=True)
        for k, v in serializer.validated_data.items():
            setattr(floor, k, v)
        floor.save()
        return Response(FloorSerializer(floor).data, status=status.HTTP_200_OK)

    @extend_schema(responses={204: None})
    def delete(self, request, id: uuid.UUID):
        _, floor = self.get_object(request, id)
        try:
            floor.delete()
        except ProtectedError:
            raise ConflictError("Cannot remove a floor that still contains rooms.")
        return Response(status=status.HTTP_204_NO_CONTENT)


class OwnerRoomListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(operation_id="owner_rooms_list", responses={200: RoomSerializer(many=True)})
    def get(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        rooms = Room.objects.filter(hostel=hostel).select_related("floor").order_by("floor__number", "room_number")
        floor_id = request.query_params.get("floor_id")
        if floor_id:
            rooms = rooms.filter(floor_id=floor_id)
        return Response(
            {
                "results": RoomSerializer(
                    rooms, many=True, context={"request": request, "hostel": hostel, "owner_preview": True}
                ).data
            },
            status=status.HTTP_200_OK,
        )

    @extend_schema(request=RoomSerializer, responses={201: RoomSerializer})
    def post(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        serializer = RoomSerializer(data=request.data, context={"request": request, "hostel": hostel, "owner_preview": True})
        serializer.is_valid(raise_exception=True)
        room = serializer.save()
        return Response(
            RoomSerializer(room, context={"request": request, "hostel": hostel, "owner_preview": True}).data,
            status=status.HTTP_201_CREATED,
        )


class OwnerRoomDetailView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    def get_object(self, request, id: uuid.UUID) -> tuple[Hostel, Room]:
        hostel = _get_owner_hostel_or_404(request.user)
        room = Room.objects.filter(id=id, hostel=hostel).select_related("floor").first()
        if room is None:
            raise NotFound("Room not found.")
        return hostel, room

    @extend_schema(operation_id="owner_rooms_retrieve", responses={200: RoomSerializer})
    def get(self, request, id: uuid.UUID):
        hostel, room = self.get_object(request, id)
        return Response(
            RoomSerializer(room, context={"request": request, "hostel": hostel, "owner_preview": True}).data,
            status=status.HTTP_200_OK,
        )

    @extend_schema(request=RoomSerializer, responses={200: RoomSerializer})
    def patch(self, request, id: uuid.UUID):
        hostel, room = self.get_object(request, id)
        serializer = RoomSerializer(
            room, data=request.data, partial=True, context={"request": request, "hostel": hostel, "owner_preview": True}
        )
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        return Response(
            RoomSerializer(updated, context={"request": request, "hostel": hostel, "owner_preview": True}).data,
            status=status.HTTP_200_OK,
        )

    @extend_schema(responses={204: None})
    def delete(self, request, id: uuid.UUID):
        _, room = self.get_object(request, id)
        if room.filled_beds > 0:
            raise ConflictError("Cannot remove a room with currently occupied beds.")
        room.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class OwnerRoomOccupancyView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(request=RoomOccupancyUpdateSerializer, responses={200: RoomSerializer})
    def patch(self, request, id: uuid.UUID):
        hostel = _get_owner_hostel_or_404(request.user)
        if not Room.objects.filter(id=id, hostel=hostel).exists():
            raise NotFound("Room not found.")
        serializer = RoomOccupancyUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        room = update_room_occupancy(
            hostel,
            id,
            delta=serializer.validated_data.get("delta"),
            filled_beds=serializer.validated_data.get("filled_beds"),
        )
        return Response(
            RoomSerializer(room, context={"request": request, "hostel": hostel, "owner_preview": True}).data,
            status=status.HTTP_200_OK,
        )


class OwnerFacilitiesView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        selected = hostel.facilities.all().order_by("display_order", "title")
        catalog = Facility.objects.all().order_by("display_order", "title")
        return Response(
            {
                "selected_ids": [str(f.id) for f in selected],
                "facilities": FacilitySerializer(selected, many=True).data,
                "catalog": FacilitySerializer(catalog, many=True).data,
            },
            status=status.HTTP_200_OK,
        )

    @extend_schema(request=OwnerFacilitiesUpdateSerializer, responses={200: OpenApiTypes.OBJECT})
    def put(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        serializer = OwnerFacilitiesUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        facility_ids = serializer.validated_data["facility_ids"]
        facilities = list(Facility.objects.filter(id__in=facility_ids))
        if len(facilities) != len(set(facility_ids)):
            return Response(
                {
                    "code": "validation_error",
                    "message": "One or more selected facilities do not exist.",
                    "errors": {"facility_ids": ["Invalid facility identifier supplied."]},
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        hostel.facilities.set(facilities)
        selected = hostel.facilities.all().order_by("display_order", "title")
        catalog = Facility.objects.all().order_by("display_order", "title")
        return Response(
            {
                "selected_ids": [str(f.id) for f in selected],
                "facilities": FacilitySerializer(selected, many=True).data,
                "catalog": FacilitySerializer(catalog, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class OwnerFoodMenuView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        menu = ensure_weekly_food_menu(hostel)
        return Response(
            {
                "food_note": hostel.food_note,
                "meal_timings": hostel.meal_timings,
                "menu": FoodMenuDaySerializer(menu, many=True).data,
            },
            status=status.HTTP_200_OK,
        )

    @extend_schema(request=OwnerFoodMenuUpdateSerializer, responses={200: OpenApiTypes.OBJECT})
    @transaction.atomic
    def put(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        serializer = OwnerFoodMenuUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        hostel.food_note = data["food_note"].strip()
        hostel.meal_timings = data["meal_timings"]
        hostel.save(update_fields=["food_note", "meal_timings", "updated_at"])

        ensure_weekly_food_menu(hostel)
        for entry in data["menu"]:
            FoodMenu.objects.filter(hostel=hostel, day_of_week=entry["day_of_week"]).update(
                morning=entry["morning"].strip(),
                afternoon=entry["afternoon"].strip(),
                night=entry["night"].strip(),
            )

        menu = list(FoodMenu.objects.filter(hostel=hostel).order_by("day_of_week"))
        return Response(
            {
                "food_note": hostel.food_note,
                "meal_timings": hostel.meal_timings,
                "menu": FoodMenuDaySerializer(menu, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class OwnerPhotoListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(responses={200: HostelPhotoSerializer(many=True)})
    def get(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        photos = HostelPhoto.objects.filter(hostel=hostel).order_by("-created_at")
        return Response(
            {
                "results": HostelPhotoSerializer(
                    photos, many=True, context={"request": request, "owner_preview": True}
                ).data
            },
            status=status.HTTP_200_OK,
        )

    @extend_schema(request=HostelPhotoUploadSerializer, responses={201: HostelPhotoSerializer})
    def post(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        serializer = HostelPhotoUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        clean_file = data["image"]

        photo = HostelPhoto(
            hostel=hostel,
            category=data["category"],
            title=data["title"],
        )
        photo.image.save(clean_file.name, clean_file, save=True)
        return Response(
            HostelPhotoSerializer(photo, context={"request": request, "owner_preview": True}).data,
            status=status.HTTP_201_CREATED,
        )


class OwnerPhotoDeleteView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(responses={204: None})
    def delete(self, request, id: uuid.UUID):
        hostel = _get_owner_hostel_or_404(request.user)
        photo = HostelPhoto.objects.filter(id=id, hostel=hostel).first()
        if photo is None:
            raise NotFound("Photo not found.")
        storage = photo.image.storage
        file_name = photo.image.name
        photo.delete()
        if file_name:
            storage.delete(file_name)
        return Response(status=status.HTTP_204_NO_CONTENT)


class OwnerReportsView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        floors = list(Floor.objects.filter(hostel=hostel).order_by("number"))
        rooms = list(Room.objects.filter(hostel=hostel).select_related("floor").order_by("floor__number", "room_number"))

        total_beds = sum(r.total_beds for r in rooms)
        filled_beds = sum(r.filled_beds for r in rooms)
        available_beds = total_beds - filled_beds
        occupancy_percentage = round((filled_beds / total_beds) * 100) if total_beds > 0 else 0
        total_bookings = Booking.objects.filter(hostel=hostel).count()

        floor_breakdown = []
        for floor in floors:
            f_rooms = [r for r in rooms if r.floor_id == floor.id]
            f_beds = sum(r.total_beds for r in f_rooms)
            f_filled = sum(r.filled_beds for r in f_rooms)
            floor_breakdown.append(
                {
                    "floor_id": str(floor.id),
                    "floor_number": floor.number,
                    "label": floor.label,
                    "rooms_count": len(f_rooms),
                    "total_beds": f_beds,
                    "filled_beds": f_filled,
                    "available_beds": f_beds - f_filled,
                    "occupancy_percentage": round((f_filled / f_beds) * 100) if f_beds > 0 else 0,
                }
            )

        room_breakdown = RoomSerializer(
            rooms, many=True, context={"request": request, "hostel": hostel, "owner_preview": True}
        ).data

        return Response(
            {
                "total_rooms": len(rooms),
                "total_floors": len(floors),
                "total_beds": total_beds,
                "filled_beds": filled_beds,
                "available_beds": available_beds,
                "occupancy_percentage": occupancy_percentage,
                "total_bookings": total_bookings,
                "floor_breakdown": floor_breakdown,
                "room_breakdown": room_breakdown,
            },
            status=status.HTTP_200_OK,
        )


class OwnerReportsExportView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(responses={200: OpenApiTypes.STR})
    def get(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        rooms = Room.objects.filter(hostel=hostel).select_related("floor").order_by("floor__number", "room_number")

        response = HttpResponse(content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="sri-sadan-room-report.csv"'
        writer = csv.writer(response)
        writer.writerow(["Room", "Floor", "Sharing", "Total beds", "Filled beds", "Available beds", "Monthly rent"])
        for room in rooms:
            writer.writerow(
                [
                    _safe_csv_cell(room.room_number),
                    room.floor.number,
                    room.sharing,
                    room.total_beds,
                    room.filled_beds,
                    room.available_beds,
                    f"{room.monthly_rent:.2f}",
                ]
            )
        return response


class OwnerSettingsView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        hostel = (
            Hostel.objects.filter(owner=request.user).order_by("created_at").first()
        )
        return Response(
            {
                "notifications_enabled": request.user.notifications_enabled,
                "hostel_id": str(hostel.id) if hostel else None,
                "hostel_name": hostel.name if hostel else None,
                "hostel_address": hostel.address if hostel else None,
                "verification_status": hostel.verification_status if hostel else None,
            },
            status=status.HTTP_200_OK,
        )

    @extend_schema(request=OpenApiTypes.OBJECT, responses={200: OpenApiTypes.OBJECT})
    def patch(self, request):
        val = request.data.get("notifications_enabled")
        if not isinstance(val, bool):
            return Response(
                {
                    "code": "validation_error",
                    "message": "Please provide a valid boolean value for notifications_enabled.",
                    "errors": {"notifications_enabled": ["Must be a boolean."]},
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        request.user.notifications_enabled = val
        request.user.save(update_fields=["notifications_enabled", "updated_at"])
        return self.get(request)


class OwnerPreviewView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        rooms = list(Room.objects.filter(hostel=hostel).select_related("floor").order_by("floor__number", "room_number"))
        photos = HostelPhoto.objects.filter(hostel=hostel).order_by("-created_at")
        menu = ensure_weekly_food_menu(hostel)
        ctx = {"request": request, "owner_preview": True, "hostel": hostel}
        return Response(
            {
                "is_owner_preview": True,
                "hostel": HostelDetailSerializer(hostel, context=ctx).data,
                "room_listings": build_room_listings_summary(rooms, stay_duration=StayDuration.MONTHLY.value),
                "short_stay_room_listings": build_room_listings_summary(rooms, stay_duration=StayDuration.SHORT.value),
                "rooms": RoomSerializer(rooms, many=True, context=ctx).data,
                "food_menu": FoodMenuDaySerializer(menu, many=True).data,
                "photos": HostelPhotoSerializer(photos, many=True, context=ctx).data,
            },
            status=status.HTTP_200_OK,
        )
