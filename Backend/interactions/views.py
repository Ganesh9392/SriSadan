"""Views for reviews, weekly updates, and contact enquiries."""

import uuid
from django.conf import settings
from django.core.mail import send_mail
from django.db.models import Avg, Count
from django.utils import timezone
from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework import generics, status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from bookings.models import Booking, BookingStatus
from config.exceptions import ConflictError
from hostels.views import _get_owner_hostel_or_404, _get_public_hostel_or_404
from interactions.models import ContactInquiry, Review, ReviewStatus, WeeklyUpdate
from interactions.serializers import (
    ContactInquiryCreateSerializer,
    OwnerReviewReplySerializer,
    PublicReviewSerializer,
    ReviewCreateSerializer,
    WeeklyUpdateCreateSerializer,
    WeeklyUpdateSerializer,
)
from users.permissions import IsEmailVerified, IsOwner, IsResident
from users.throttles import ContactInquiryRateThrottle


class HostelReviewsPublicView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = PublicReviewSerializer

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if getattr(self, "swagger_fake_view", False):
            self.hostel = None
        else:
            self.hostel = _get_public_hostel_or_404(self.kwargs["id"])

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False) or self.hostel is None:
            return Review.objects.none()
        return (
            Review.objects.filter(hostel=self.hostel, status=ReviewStatus.PUBLISHED)
            .select_related("resident")
            .order_by("-created_at")
        )

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        agg = Review.objects.filter(hostel=self.hostel, status=ReviewStatus.PUBLISHED).aggregate(
            avg=Avg("rating"),
            count=Count("id"),
        )
        response.data["average_rating"] = round(float(agg["avg"] or 0.0), 1)
        response.data["review_count"] = int(agg["count"] or 0)
        return response

    @extend_schema(request=ReviewCreateSerializer, responses={201: PublicReviewSerializer})
    def post(self, request, id: str):
        for perm in (IsAuthenticated(), IsResident(), IsEmailVerified()):
            if not perm.has_permission(request, self):
                raise PermissionDenied(getattr(perm, "message", "Authentication required."))

        hostel = _get_public_hostel_or_404(id)
        has_confirmed_booking = Booking.objects.filter(
            resident=request.user,
            hostel=hostel,
            status=BookingStatus.CONFIRMED,
        ).exists()
        if not has_confirmed_booking:
            raise PermissionDenied(
                "Only residents with a confirmed booking enquiry for this hostel may submit a review."
            )

        if Review.objects.filter(hostel=hostel, resident=request.user).exists():
            raise ConflictError("You have already submitted a review for this hostel.")

        serializer = ReviewCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        review = Review.objects.create(
            hostel=hostel,
            resident=request.user,
            rating=serializer.validated_data["rating"],
            comment=serializer.validated_data["comment"],
            status=ReviewStatus.PENDING,
        )
        return Response(PublicReviewSerializer(review).data, status=status.HTTP_201_CREATED)


class ContactInquiryCreateView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ContactInquiryRateThrottle]

    @extend_schema(request=ContactInquiryCreateSerializer, responses={201: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = ContactInquiryCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        inquiry = ContactInquiry.objects.create(**serializer.validated_data)

        support_email = getattr(settings, "SUPPORT_NOTIFICATION_EMAIL", "")
        if support_email:
            try:
                send_mail(
                    subject=f"[SRI SADAN Contact] {inquiry.kind} from {inquiry.name}",
                    message=(
                        f"Name: {inquiry.name}\n"
                        f"Email: {inquiry.email}\n"
                        f"Phone: {inquiry.phone}\n"
                        f"Category: {inquiry.kind}\n\n"
                        f"{inquiry.message}\n"
                    ),
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    recipient_list=[support_email],
                    fail_silently=True,
                )
            except Exception:
                pass

        return Response(
            {
                "id": str(inquiry.id),
                "message": "Thanks for reaching out. Your enquiry has been received by the SRI SADAN team.",
            },
            status=status.HTTP_201_CREATED,
        )


class OwnerReviewListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsOwner]
    serializer_class = PublicReviewSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Review.objects.none()
        hostel = _get_owner_hostel_or_404(self.request.user)
        return (
            Review.objects.filter(hostel=hostel)
            .exclude(status=ReviewStatus.HIDDEN)
            .select_related("resident")
            .order_by("-created_at")
        )


class OwnerReviewReplyView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(request=OwnerReviewReplySerializer, responses={200: PublicReviewSerializer})
    def patch(self, request, id: uuid.UUID):
        hostel = _get_owner_hostel_or_404(request.user)
        review = Review.objects.filter(id=id, hostel=hostel).select_related("resident").first()
        if review is None:
            raise NotFound("Review not found for your hostel.")

        serializer = OwnerReviewReplySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        review.owner_reply = serializer.validated_data["owner_reply"]
        review.owner_replied_at = timezone.now()
        review.save(update_fields=["owner_reply", "owner_replied_at", "updated_at"])
        return Response(PublicReviewSerializer(review).data, status=status.HTTP_200_OK)


class OwnerWeeklyUpdateListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsOwner]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        updates = WeeklyUpdate.objects.filter(hostel=hostel).select_related("author").order_by("-created_at")[:50]
        return Response({"results": WeeklyUpdateSerializer(updates, many=True).data}, status=status.HTTP_200_OK)

    @extend_schema(request=WeeklyUpdateCreateSerializer, responses={201: WeeklyUpdateSerializer})
    def post(self, request):
        hostel = _get_owner_hostel_or_404(request.user)
        serializer = WeeklyUpdateCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        update = WeeklyUpdate.objects.create(
            hostel=hostel,
            author=request.user,
            message=serializer.validated_data["message"],
        )
        return Response(WeeklyUpdateSerializer(update).data, status=status.HTTP_201_CREATED)
