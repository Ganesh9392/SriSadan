"""Views for resident booking enquiries and owner booking management."""

import uuid
from django.db import IntegrityError, transaction
from django.utils import timezone
from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework import generics, status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from bookings.models import Booking, BookingStatus
from bookings.serializers import (
    BookingCreateSerializer,
    BookingSerializer,
    OwnerBookingStatusSerializer,
    VisitorBookingCreateSerializer,
)
from config.exceptions import ConflictError
from hostels.views import _get_owner_hostel_or_404
from users.permissions import IsEmailVerified, IsOwner, IsResident


class ResidentBookingCreateView(APIView):
    permission_classes = [IsAuthenticated, IsResident, IsEmailVerified]

    @extend_schema(request=BookingCreateSerializer, responses={201: BookingSerializer})
    def post(self, request):
        serializer = BookingCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        hostel = data["hostel"]
        room_type = data["resolved_room_type"]
        stay_duration = data["stay_duration"]

        if Booking.objects.filter(
            resident=request.user,
            hostel=hostel,
            room_type=room_type,
            stay_duration=stay_duration,
            status=BookingStatus.PENDING,
        ).exists():
            raise ConflictError("You already have a pending enquiry for this room option at this hostel.")

        try:
            with transaction.atomic():
                booking = Booking.objects.create(
                    resident=request.user,
                    hostel=hostel,
                    room_sharing=data.get("room_sharing"),
                    room_type=room_type,
                    stay_duration=stay_duration,
                    check_in_date=data.get("check_in_date"),
                    check_out_date=data.get("check_out_date"),
                    billable_days=data.get("billable_days"),
                    daily_rate=data.get("daily_rate"),
                    monthly_rate=data.get("monthly_rate"),
                    estimated_total=data.get("estimated_total"),
                    notes=(data.get("notes") or "").strip(),
                    status=BookingStatus.PENDING,
                )
        except IntegrityError:
            raise ConflictError("You already have a pending enquiry for this room option at this hostel.")

        return Response(BookingSerializer(booking).data, status=status.HTTP_201_CREATED)


class VisitorBookingCreateView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(request=VisitorBookingCreateSerializer, responses={201: BookingSerializer})
    def post(self, request):
        serializer = VisitorBookingCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        hostel = data["hostel"]
        room_type = data["resolved_room_type"]
        stay_duration = data["stay_duration"]

        try:
            with transaction.atomic():
                booking = Booking.objects.create(
                    resident=None,
                    hostel=hostel,
                    guest_name=data["guest_name"].strip(),
                    guest_phone=data["guest_phone"].strip(),
                    guest_email=data["guest_email"].strip(),
                    room_sharing=data.get("room_sharing"),
                    room_type=room_type,
                    stay_duration=stay_duration,
                    check_in_date=data.get("check_in_date"),
                    check_out_date=data.get("check_out_date"),
                    billable_days=data.get("billable_days"),
                    daily_rate=data.get("daily_rate"),
                    monthly_rate=data.get("monthly_rate"),
                    estimated_total=data.get("estimated_total"),
                    notes=(data.get("notes") or "").strip(),
                    status=BookingStatus.PENDING,
                )
        except IntegrityError:
            raise ConflictError("A pending enquiry for this room option at this hostel already exists.")

        return Response(BookingSerializer(booking).data, status=status.HTTP_201_CREATED)


class ResidentMyBookingListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsResident]
    serializer_class = BookingSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Booking.objects.none()
        return (
            Booking.objects.filter(resident=self.request.user)
            .select_related("hostel", "resident")
            .order_by("-created_at")
        )


class ResidentMyBookingDetailView(APIView):
    permission_classes = [IsAuthenticated, IsResident]

    @extend_schema(responses={200: BookingSerializer})
    def get(self, request, id: uuid.UUID):
        booking = (
            Booking.objects.filter(id=id, resident=request.user)
            .select_related("hostel", "resident")
            .first()
        )
        if booking is None:
            raise NotFound("Booking enquiry not found.")
        return Response(BookingSerializer(booking).data, status=status.HTTP_200_OK)


class OwnerBookingListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsOwner]
    serializer_class = BookingSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Booking.objects.none()
        hostel = _get_owner_hostel_or_404(self.request.user)
        qs = (
            Booking.objects.filter(hostel=hostel)
            .select_related("hostel", "resident")
            .order_by("-created_at")
        )
        status_param = self.request.query_params.get("status")
        if status_param in (BookingStatus.PENDING, BookingStatus.CONFIRMED, BookingStatus.CANCELLED):
            qs = qs.filter(status=status_param)
        return qs

    def list(self, request, *args, **kwargs):
        hostel = _get_owner_hostel_or_404(request.user)
        response = super().list(request, *args, **kwargs)
        pending_count = Booking.objects.filter(hostel=hostel, status=BookingStatus.PENDING).count()
        response.data["pending_count"] = pending_count
        return response


class OwnerBookingStatusUpdateView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(request=OwnerBookingStatusSerializer, responses={200: BookingSerializer})
    def patch(self, request, id: uuid.UUID):
        hostel = _get_owner_hostel_or_404(request.user)
        booking = (
            Booking.objects.select_related("hostel", "resident")
            .filter(id=id, hostel=hostel)
            .first()
        )
        if booking is None:
            raise NotFound("Booking enquiry not found for your hostel.")

        serializer = OwnerBookingStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        next_status = serializer.validated_data["status"]

        if booking.status != BookingStatus.PENDING:
            raise ConflictError(f"Booking is already {booking.status} and cannot be transitioned again.")

        # Explicitly does not mutate Room.filled_beds: enquiry confirmation != bed allocation.
        now = timezone.now()
        updated = Booking.objects.filter(
            id=booking.id,
            hostel=hostel,
            status=BookingStatus.PENDING,
        ).update(
            status=next_status,
            status_updated_at=now,
            updated_at=now,
        )
        if updated == 0:
            booking.refresh_from_db(fields=["status"])
            raise ConflictError(f"Booking is already {booking.status} and cannot be transitioned again.")

        booking.refresh_from_db()
        return Response(BookingSerializer(booking).data, status=status.HTTP_200_OK)
