"""Booking enquiry workflow, isolation, and occupancy-separation tests."""

from decimal import Decimal
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from bookings.models import Booking, BookingStatus
from hostels.models import AccommodationType, Floor, Hostel, Room, VerificationStatus
from users.models import User, UserRole


class BookingTests(APITestCase):
    def setUp(self):
        self.owner1 = User.objects.create_user(
            email="owner1@example.com",
            phone="+919810000001",
            full_name="Owner One",
            password="StrongPassword!123",
            role=UserRole.OWNER,
            is_email_verified=True,
        )
        self.owner2 = User.objects.create_user(
            email="owner2@example.com",
            phone="+919810000002",
            full_name="Owner Two",
            password="StrongPassword!123",
            role=UserRole.OWNER,
            is_email_verified=True,
        )
        self.resident1 = User.objects.create_user(
            email="res1@example.com",
            phone="+919810000003",
            full_name="Resident One",
            password="StrongPassword!123",
            role=UserRole.RESIDENT,
            is_email_verified=True,
        )
        self.resident2 = User.objects.create_user(
            email="res2@example.com",
            phone="+919810000004",
            full_name="Resident Two",
            password="StrongPassword!123",
            role=UserRole.RESIDENT,
            is_email_verified=True,
        )

        self.approved_hostel = Hostel.objects.create(
            owner=self.owner1,
            owner_contact_name="Owner One",
            contact_phone="+919810000001",
            name="Palm Residency",
            slug="palm-residency",
            city="Bengaluru",
            locality="Indiranagar",
            address="12 Main Road Indiranagar Bengaluru",
            accommodation_type=AccommodationType.CO_LIVING,
            starting_monthly_rent=Decimal("10000.00"),
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
            verified_at=timezone.now(),
        )
        floor1 = Floor.objects.create(hostel=self.approved_hostel, number=1)
        self.room_twin = Room.objects.create(
            hostel=self.approved_hostel,
            floor=floor1,
            room_number="101",
            sharing=2,
            total_beds=2,
            filled_beds=0,
            monthly_rent=Decimal("16500.00"),
        )
        self.pending_hostel = Hostel.objects.create(
            owner=self.owner2,
            owner_contact_name="Owner Two",
            contact_phone="+919810000002",
            name="Pending Stay",
            slug="pending-stay",
            city="Pune",
            locality="Viman Nagar",
            address="99 Airport Road Pune 411014",
            accommodation_type=AccommodationType.BOYS,
            starting_monthly_rent=Decimal("9000.00"),
            verification_status=VerificationStatus.PENDING,
            is_active=True,
        )

    def test_booking_preserves_room_sharing_prevents_duplicates_and_separates_occupancy(self):
        # Resident creates Twin sharing booking
        self.client.force_authenticate(user=self.resident1)
        create_res = self.client.post(
            reverse("booking-create"),
            {"hostel_id": str(self.approved_hostel.id), "room_sharing": 2},
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_res.data["room_type"], "Twin sharing")
        self.assertEqual(create_res.data["room_sharing"], 2)
        self.assertEqual(create_res.data["status"], "pending")
        booking_id = create_res.data["id"]

        # Duplicate pending booking for same room option rejected with 409
        dup_res = self.client.post(
            reverse("booking-create"),
            {"hostel_id": str(self.approved_hostel.id), "room_sharing": 2},
            format="json",
        )
        self.assertEqual(dup_res.status_code, status.HTTP_409_CONFLICT)

        # Invalid room sharing rejected
        bad_room = self.client.post(
            reverse("booking-create"),
            {"hostel_id": str(self.approved_hostel.id), "room_sharing": 6},
            format="json",
        )
        self.assertEqual(bad_room.status_code, status.HTTP_400_BAD_REQUEST)

        # Unapproved hostel rejected
        bad_hostel = self.client.post(
            reverse("booking-create"),
            {"hostel_id": str(self.pending_hostel.id), "room_sharing": None},
            format="json",
        )
        self.assertEqual(bad_hostel.status_code, status.HTTP_400_BAD_REQUEST)

        # Resident 2 cannot view Resident 1's booking
        self.client.force_authenticate(user=self.resident2)
        other_res = self.client.get(reverse("booking-my-detail", kwargs={"id": booking_id}))
        self.assertEqual(other_res.status_code, status.HTTP_404_NOT_FOUND)

        # Owner 2 cannot view or confirm Owner 1's booking
        self.client.force_authenticate(user=self.owner2)
        cross_list = self.client.get(reverse("owner-booking-list"))
        self.assertEqual(cross_list.data["count"], 0)
        cross_patch = self.client.patch(
            reverse("owner-booking-status", kwargs={"id": booking_id}),
            {"status": BookingStatus.CONFIRMED},
            format="json",
        )
        self.assertEqual(cross_patch.status_code, status.HTTP_404_NOT_FOUND)

        # Owner 1 confirms booking — occupancy must remain unchanged
        self.client.force_authenticate(user=self.owner1)
        confirm_res = self.client.patch(
            reverse("owner-booking-status", kwargs={"id": booking_id}),
            {"status": BookingStatus.CONFIRMED},
            format="json",
        )
        self.assertEqual(confirm_res.status_code, status.HTTP_200_OK)
        self.assertEqual(confirm_res.data["status"], "confirmed")
        self.room_twin.refresh_from_db()
        self.assertEqual(self.room_twin.filled_beds, 0)

        # Invalid status transition (confirmed -> cancelled) rejected with 409
        invalid_transition = self.client.patch(
            reverse("owner-booking-status", kwargs={"id": booking_id}),
            {"status": BookingStatus.CANCELLED},
            format="json",
        )
        self.assertEqual(invalid_transition.status_code, status.HTTP_409_CONFLICT)
