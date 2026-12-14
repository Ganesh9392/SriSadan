"""Booking enquiry workflow, isolation, and occupancy-separation tests."""

from datetime import timedelta
from decimal import Decimal
import threading
from django.test import TransactionTestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from bookings.models import Booking, BookingStatus
from hostels.models import AccommodationType, Floor, Hostel, Room, StayDuration, VerificationStatus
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

    def test_short_stay_booking_date_validation_and_total_calculation(self):
        self.approved_hostel.supports_short_stay = True
        self.approved_hostel.save(update_fields=["supports_short_stay"])
        self.room_twin.supports_short_stay = True
        self.room_twin.daily_rent = Decimal("1000.00")
        self.room_twin.save(update_fields=["supports_short_stay", "daily_rent"])

        self.client.force_authenticate(user=self.resident1)
        today = timezone.localdate()
        check_in = today + timedelta(days=1)
        check_out = check_in + timedelta(days=3)

        # Missing dates rejected for Short Stay
        missing_dates = self.client.post(
            reverse("booking-create"),
            {
                "hostel_id": str(self.approved_hostel.id),
                "stay_duration": StayDuration.SHORT,
                "room_sharing": 2,
            },
            format="json",
        )
        self.assertEqual(missing_dates.status_code, status.HTTP_400_BAD_REQUEST)

        # Check-out <= check-in rejected
        bad_order = self.client.post(
            reverse("booking-create"),
            {
                "hostel_id": str(self.approved_hostel.id),
                "stay_duration": StayDuration.SHORT,
                "room_sharing": 2,
                "check_in_date": check_in.isoformat(),
                "check_out_date": check_in.isoformat(),
            },
            format="json",
        )
        self.assertEqual(bad_order.status_code, status.HTTP_400_BAD_REQUEST)

        # Dates rejected on Monthly Stay
        monthly_with_dates = self.client.post(
            reverse("booking-create"),
            {
                "hostel_id": str(self.approved_hostel.id),
                "stay_duration": StayDuration.MONTHLY,
                "room_sharing": 2,
                "check_in_date": check_in.isoformat(),
                "check_out_date": check_out.isoformat(),
            },
            format="json",
        )
        self.assertEqual(monthly_with_dates.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid Short Stay booking computes 3 billable days * ₹1,000 = ₹3,000.00
        ok_res = self.client.post(
            reverse("booking-create"),
            {
                "hostel_id": str(self.approved_hostel.id),
                "stay_duration": StayDuration.SHORT,
                "room_sharing": 2,
                "check_in_date": check_in.isoformat(),
                "check_out_date": check_out.isoformat(),
                "notes": "3-day workshop visit",
            },
            format="json",
        )
        self.assertEqual(ok_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ok_res.data["stay_duration"], "Short Stay")
        self.assertEqual(ok_res.data["billable_days"], 3)
        self.assertEqual(ok_res.data["daily_rate"], "1000.00")
        self.assertEqual(ok_res.data["estimated_total"], "3000.00")

        # Owner receives full short-stay details
        self.client.force_authenticate(user=self.owner1)
        owner_list = self.client.get(reverse("owner-booking-list"))
        self.assertEqual(owner_list.data["count"], 1)
        self.assertEqual(owner_list.data["results"][0]["estimated_total"], "3000.00")
        self.assertEqual(owner_list.data["results"][0]["billable_days"], 3)


class ConcurrentBookingTests(TransactionTestCase):
    """Verify duplicate booking prevention and single-transition status updates under concurrency on SQLite."""


class VisitorBookingTests(APITestCase):
    """Tests for anonymous visitor booking enquiry via POST /api/v1/bookings/visitor/."""

    def setUp(self):
        self.owner = User.objects.create_user(
            email="visitor_owner@example.com",
            phone="+919810000020",
            full_name="Visitor Owner",
            password="StrongPassword!123",
            role=UserRole.OWNER,
            is_email_verified=True,
        )
        self.hostel = Hostel.objects.create(
            owner=self.owner,
            owner_contact_name="Visitor Owner",
            contact_phone="+919810000020",
            name="Visitor Hostel",
            slug="visitor-hostel",
            city="Chennai",
            locality="T Nagar",
            address="12 Main Road T Nagar Chennai",
            accommodation_type=AccommodationType.CO_LIVING,
            starting_monthly_rent=Decimal("10000.00"),
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
            verified_at=timezone.now(),
        )
        self.floor = Floor.objects.create(hostel=self.hostel, number=1)
        self.monthly_room = Room.objects.create(
            hostel=self.hostel,
            floor=self.floor,
            room_number="101",
            sharing=2,
            total_beds=2,
            filled_beds=0,
            monthly_rent=Decimal("16000.00"),
        )
        self.short_room = Room.objects.create(
            hostel=self.hostel,
            floor=self.floor,
            room_number="102",
            sharing=1,
            total_beds=1,
            filled_beds=0,
            monthly_rent=Decimal("8000.00"),
            daily_rent=Decimal("500.00"),
            supports_short_stay=True,
        )

    def test_visitor_can_submit_monthly_stay_enquiry(self):
        """Anonymous visitor can submit a valid monthly-stay request."""
        response = self.client.post(
            reverse("visitor-booking-create"),
            {
                "guest_name": "Guest User",
                "guest_phone": "+919810000099",
                "guest_email": "guest@example.com",
                "hostel_id": str(self.hostel.id),
                "stay_duration": "Monthly Stay",
                "room_sharing": 2,
                "notes": "Need a room for next month",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["status"], "pending")
        self.assertEqual(response.data["guest_name"], "Guest User")
        self.assertEqual(response.data["guest_phone"], "+919810000099")
        self.assertEqual(response.data["guest_email"], "guest@example.com")
        self.assertEqual(response.data["hostel_name"], "Visitor Hostel")
        self.assertEqual(response.data["room_type"], "Twin sharing")
        self.assertEqual(response.data["stay_duration"], "Monthly Stay")
        # No resident account created
        self.assertTrue("resident" not in response.data or response.data.get("guest_name") == "Guest User")
        booking = Booking.objects.get(reference=response.data["reference"])
        self.assertIsNone(booking.resident_id)
        self.assertEqual(booking.hostel_id, self.hostel.id)
        self.assertEqual(booking.status, BookingStatus.PENDING)

    def test_visitor_can_submit_short_stay_enquiry(self):
        """Anonymous visitor can submit a valid short-stay request."""
        self.hostel.supports_short_stay = True
        self.hostel.save(update_fields=["supports_short_stay"])

        today = timezone.localdate()
        check_in = today + timedelta(days=1)
        check_out = check_in + timedelta(days=3)

        response = self.client.post(
            reverse("visitor-booking-create"),
            {
                "guest_name": "Short Stay Guest",
                "guest_phone": "+919810000088",
                "guest_email": "short@example.com",
                "hostel_id": str(self.hostel.id),
                "stay_duration": "Short Stay",
                "room_sharing": 1,
                "check_in_date": check_in.isoformat(),
                "check_out_date": check_out.isoformat(),
                "notes": "3-day visit",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["status"], "pending")
        self.assertEqual(response.data["stay_duration"], "Short Stay")
        self.assertEqual(response.data["room_type"], "Single room")
        self.assertEqual(response.data["billable_days"], 3)
        self.assertEqual(response.data["daily_rate"], "500.00")
        self.assertEqual(response.data["estimated_total"], "1500.00")
        booking = Booking.objects.get(reference=response.data["reference"])
        self.assertIsNone(booking.resident_id)
        self.assertEqual(booking.hostel_id, self.hostel.id)
        self.assertEqual(booking.status, BookingStatus.PENDING)

    def test_visitor_missing_required_fields_rejected(self):
        """Missing required guest fields are rejected."""
        response = self.client.post(
            reverse("visitor-booking-create"),
            {
                "hostel_id": str(self.hostel.id),
                "stay_duration": "Monthly Stay",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_visitor_invalid_short_stay_dates_rejected(self):
        """Invalid short-stay dates are rejected."""
        self.hostel.supports_short_stay = True
        self.hostel.save(update_fields=["supports_short_stay"])

        today = timezone.localdate()
        check_in = today + timedelta(days=1)

        # Check-out <= check-in rejected
        response = self.client.post(
            reverse("visitor-booking-create"),
            {
                "guest_name": "Bad Date Guest",
                "guest_phone": "+919810000077",
                "guest_email": "baddate@example.com",
                "hostel_id": str(self.hostel.id),
                "stay_duration": "Short Stay",
                "room_sharing": 1,
                "check_in_date": check_in.isoformat(),
                "check_out_date": check_in.isoformat(),
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        # Past check-in rejected
        past_date = today - timedelta(days=1)
        response = self.client.post(
            reverse("visitor-booking-create"),
            {
                "guest_name": "Past Date Guest",
                "guest_phone": "+919810000077",
                "guest_email": "past@example.com",
                "hostel_id": str(self.hostel.id),
                "stay_duration": "Short Stay",
                "room_sharing": 1,
                "check_in_date": past_date.isoformat(),
                "check_out_date": (past_date + timedelta(days=1)).isoformat(),
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_visitor_invalid_room_selection_rejected(self):
        """Invalid room selection for short stay is rejected."""
        self.hostel.supports_short_stay = True
        self.hostel.save(update_fields=["supports_short_stay"])

        response = self.client.post(
            reverse("visitor-booking-create"),
            {
                "guest_name": "Bad Room Guest",
                "guest_phone": "+919810000066",
                "guest_email": "badroom@example.com",
                "hostel_id": str(self.hostel.id),
                "stay_duration": "Short Stay",
                "room_sharing": 99,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_visitor_unpublished_hostel_rejected(self):
        """Booking for unpublished/unavailable hostel is rejected."""
        unpublished = Hostel.objects.create(
            owner=self.owner,
            owner_contact_name="Visitor Owner",
            contact_phone="+919810000020",
            name="Unpublished Hostel",
            slug="unpublished-hostel",
            city="Chennai",
            locality="T Nagar",
            address="12 Side Road T Nagar Chennai",
            accommodation_type=AccommodationType.BOYS,
            starting_monthly_rent=Decimal("8000.00"),
            verification_status=VerificationStatus.PENDING,
            is_active=True,
        )
        response = self.client.post(
            reverse("visitor-booking-create"),
            {
                "guest_name": "Guest",
                "guest_phone": "+919810000055",
                "guest_email": "guest@example.com",
                "hostel_id": str(unpublished.id),
                "stay_duration": "Monthly Stay",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_visitor_enquiry_visible_to_correct_owner(self):
        """Visitor enquiry is visible to the correct hostel owner."""
        response = self.client.post(
            reverse("visitor-booking-create"),
            {
                "guest_name": "Owner Visible Guest",
                "guest_phone": "+919810000044",
                "guest_email": "visible@example.com",
                "hostel_id": str(self.hostel.id),
                "stay_duration": "Monthly Stay",
                "room_sharing": 2,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        # The correct owner can see it
        self.client.force_authenticate(user=self.owner)
        owner_list = self.client.get(reverse("owner-booking-list"))
        self.assertEqual(owner_list.data["count"], 1)
        self.assertEqual(owner_list.data["results"][0]["reference"], response.data["reference"])
        self.assertEqual(owner_list.data["results"][0]["guest_name"], "Owner Visible Guest")

        # Another owner cannot see it
        other_owner = User.objects.create_user(
            email="other_owner@example.com",
            phone="+919810000033",
            full_name="Other Owner",
            password="StrongPassword!123",
            role=UserRole.OWNER,
            is_email_verified=True,
        )
        other_hostel = Hostel.objects.create(
            owner=other_owner,
            owner_contact_name="Other Owner",
            contact_phone="+919810000033",
            name="Other Hostel",
            slug="other-hostel",
            city="Delhi",
            locality="Connaught Place",
            address="99 Main Road Delhi",
            accommodation_type=AccommodationType.BOYS,
            starting_monthly_rent=Decimal("9000.00"),
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
            verified_at=timezone.now(),
        )
        self.client.force_authenticate(user=other_owner)
        other_list = self.client.get(reverse("owner-booking-list"))
        self.assertEqual(other_list.data["count"], 0)

    def test_owner_can_confirm_visitor_enquiry(self):
        """Owner can confirm a visitor enquiry."""
        response = self.client.post(
            reverse("visitor-booking-create"),
            {
                "guest_name": "Confirm Guest",
                "guest_phone": "+919810000033",
                "guest_email": "confirm@example.com",
                "hostel_id": str(self.hostel.id),
                "stay_duration": "Monthly Stay",
                "room_sharing": 2,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        booking_id = response.data["id"]

        self.client.force_authenticate(user=self.owner)
        confirm_res = self.client.patch(
            reverse("owner-booking-status", kwargs={"id": booking_id}),
            {"status": "confirmed"},
            format="json",
        )
        self.assertEqual(confirm_res.status_code, status.HTTP_200_OK)
        self.assertEqual(confirm_res.data["status"], "confirmed")

    def test_owner_can_reject_visitor_enquiry(self):
        """Owner can reject a visitor enquiry."""
        response = self.client.post(
            reverse("visitor-booking-create"),
            {
                "guest_name": "Reject Guest",
                "guest_phone": "+919810000022",
                "guest_email": "reject@example.com",
                "hostel_id": str(self.hostel.id),
                "stay_duration": "Monthly Stay",
                "room_sharing": 2,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        booking_id = response.data["id"]

        self.client.force_authenticate(user=self.owner)
        reject_res = self.client.patch(
            reverse("owner-booking-status", kwargs={"id": booking_id}),
            {"status": "cancelled"},
            format="json",
        )
        self.assertEqual(reject_res.status_code, status.HTTP_200_OK)
        self.assertEqual(reject_res.data["status"], "cancelled")


class ConcurrentBookingTests(TransactionTestCase):
    """Verify duplicate booking prevention and single-transition status updates under concurrency on SQLite."""

    def setUp(self):
        self.owner = User.objects.create_user(
            email="conc_bk_owner@example.com",
            phone="+919810000011",
            full_name="Booking Owner",
            password="StrongPassword!123",
            role=UserRole.OWNER,
            is_email_verified=True,
        )
        self.resident = User.objects.create_user(
            email="conc_bk_res@example.com",
            phone="+919810000012",
            full_name="Booking Resident",
            password="StrongPassword!123",
            role=UserRole.RESIDENT,
            is_email_verified=True,
        )
        self.hostel = Hostel.objects.create(
            owner=self.owner,
            owner_contact_name="Booking Owner",
            contact_phone="+919810000011",
            name="Concurrent Booking Stay",
            slug="concurrent-booking-stay",
            city="Hyderabad",
            locality="Madhapur",
            address="12 Main Road Madhapur Hyderabad",
            accommodation_type=AccommodationType.CO_LIVING,
            starting_monthly_rent=Decimal("10000.00"),
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
            verified_at=timezone.now(),
        )
        floor1 = Floor.objects.create(hostel=self.hostel, number=1)
        Room.objects.create(
            hostel=self.hostel,
            floor=floor1,
            room_number="101",
            sharing=2,
            total_beds=2,
            filled_beds=0,
            monthly_rent=Decimal("15000.00"),
        )

    def test_concurrent_duplicate_booking_and_status_update(self):
        create_url = reverse("booking-create")
        create_results = []
        barrier = threading.Barrier(2)

        def create_worker():
            from django.db import connections

            client = APIClient()
            client.force_authenticate(user=self.resident)
            barrier.wait(timeout=5)
            res = client.post(
                create_url,
                {"hostel_id": str(self.hostel.id), "room_sharing": 2},
                format="json",
            )
            create_results.append(res.status_code)
            connections.close_all()

        t1 = threading.Thread(target=create_worker)
        t2 = threading.Thread(target=create_worker)
        t1.start()
        t2.start()
        t1.join(timeout=10)
        t2.join(timeout=10)

        self.assertEqual(sorted(create_results), [status.HTTP_201_CREATED, status.HTTP_409_CONFLICT])
        booking = Booking.objects.get(resident=self.resident, hostel=self.hostel)

        status_url = reverse("owner-booking-status", kwargs={"id": booking.id})
        status_results = []
        status_barrier = threading.Barrier(2)

        def status_worker(target_status):
            from django.db import connections

            client = APIClient()
            client.force_authenticate(user=self.owner)
            status_barrier.wait(timeout=5)
            res = client.patch(status_url, {"status": target_status}, format="json")
            status_results.append(res.status_code)
            connections.close_all()

        s1 = threading.Thread(target=status_worker, args=(BookingStatus.CONFIRMED,))
        s2 = threading.Thread(target=status_worker, args=(BookingStatus.CANCELLED,))
        s1.start()
        s2.start()
        s1.join(timeout=10)
        s2.join(timeout=10)

        self.assertEqual(sorted(status_results), [status.HTTP_200_OK, status.HTTP_409_CONFLICT])
        booking.refresh_from_db()
        self.assertIn(booking.status, [BookingStatus.CONFIRMED, BookingStatus.CANCELLED])
