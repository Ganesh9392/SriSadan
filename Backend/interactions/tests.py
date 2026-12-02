"""Tests for favourites, reviews, owner replies, weekly updates, settings, and contact enquiries."""

from decimal import Decimal
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from bookings.models import Booking, BookingStatus
from hostels.models import AccommodationType, Hostel, VerificationStatus
from interactions.models import ContactInquiry, Review, ReviewStatus
from users.models import User, UserRole


class InteractionTests(APITestCase):
    def setUp(self):
        self.owner1 = User.objects.create_user(
            email="owner1@example.com",
            phone="+919840000001",
            full_name="Owner One",
            password="StrongPassword!123",
            role=UserRole.OWNER,
            is_email_verified=True,
        )
        self.owner2 = User.objects.create_user(
            email="owner2@example.com",
            phone="+919840000002",
            full_name="Owner Two",
            password="StrongPassword!123",
            role=UserRole.OWNER,
            is_email_verified=True,
        )
        self.resident = User.objects.create_user(
            email="resident@example.com",
            phone="+919840000003",
            full_name="Resident User",
            password="StrongPassword!123",
            role=UserRole.RESIDENT,
            is_email_verified=True,
        )
        self.hostel = Hostel.objects.create(
            owner=self.owner1,
            owner_contact_name="Owner One",
            contact_phone="+919840000001",
            name="Verified Residence",
            slug="verified-residence",
            city="Bengaluru",
            locality="Indiranagar",
            address="12 Main Road Indiranagar Bengaluru",
            accommodation_type=AccommodationType.CO_LIVING,
            starting_monthly_rent=Decimal("10500.00"),
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
            verified_at=timezone.now(),
        )
        self.other_hostel = Hostel.objects.create(
            owner=self.owner2,
            owner_contact_name="Owner Two",
            contact_phone="+919840000002",
            name="Other Residence",
            slug="other-residence",
            city="Pune",
            locality="Kothrud",
            address="10 Paud Road Pune",
            accommodation_type=AccommodationType.BOYS,
            starting_monthly_rent=Decimal("9000.00"),
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
        )

    def test_favorites_persistence_and_duplicate_prevention(self):
        self.client.force_authenticate(user=self.resident)
        add1 = self.client.post(reverse("favorite-list-create"), {"hostel_id": str(self.hostel.id)}, format="json")
        self.assertEqual(add1.status_code, status.HTTP_201_CREATED)

        add2 = self.client.post(reverse("favorite-list-create"), {"hostel_id": str(self.hostel.id)}, format="json")
        self.assertEqual(add2.status_code, status.HTTP_200_OK)

        list_res = self.client.get(reverse("favorite-list-create"))
        self.assertEqual(list_res.data["hostel_ids"], [str(self.hostel.id)])

        del_res = self.client.delete(reverse("favorite-delete", kwargs={"hostel_id": self.hostel.id}))
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.client.get(reverse("favorite-list-create")).data["hostel_ids"], [])

    def test_review_eligibility_moderation_and_owner_reply_isolation(self):
        self.client.force_authenticate(user=self.resident)
        url = reverse("hostel-reviews", kwargs={"id": self.hostel.id})

        # Without confirmed booking -> 403
        ineligible = self.client.post(url, {"rating": 5, "comment": "Great place to stay!"}, format="json")
        self.assertEqual(ineligible.status_code, status.HTTP_403_FORBIDDEN)

        # With confirmed booking -> created in pending moderation status
        Booking.objects.create(
            resident=self.resident,
            hostel=self.hostel,
            room_type="Twin sharing",
            status=BookingStatus.CONFIRMED,
        )
        created = self.client.post(url, {"rating": 5, "comment": "Clean rooms and warm meals."}, format="json")
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        review_id = created.data["id"]

        # Not publicly visible until published by admin
        self.client.force_authenticate(user=None)
        public_before = self.client.get(url)
        self.assertEqual(public_before.data["review_count"], 0)
        self.assertEqual(public_before.data["average_rating"], 0.0)

        # Admin publishes review
        Review.objects.filter(id=review_id).update(status=ReviewStatus.PUBLISHED)
        public_after = self.client.get(url)
        self.assertEqual(public_after.data["review_count"], 1)
        self.assertEqual(public_after.data["average_rating"], 5.0)

        # Owner 2 cannot reply to Owner 1's review
        self.client.force_authenticate(user=self.owner2)
        cross_reply = self.client.patch(
            reverse("owner-review-reply", kwargs={"id": review_id}),
            {"owner_reply": "Unauthorized reply"},
            format="json",
        )
        self.assertEqual(cross_reply.status_code, status.HTTP_404_NOT_FOUND)

        # Owner 1 replies; cannot mutate rating/comment
        self.client.force_authenticate(user=self.owner1)
        reply_res = self.client.patch(
            reverse("owner-review-reply", kwargs={"id": review_id}),
            {"owner_reply": "Thank you for staying with us!", "rating": 1},
            format="json",
        )
        self.assertEqual(reply_res.status_code, status.HTTP_200_OK)
        self.assertEqual(reply_res.data["owner_reply"], "Thank you for staying with us!")
        self.assertEqual(reply_res.data["rating"], 5)

    def test_weekly_updates_settings_and_contact_inquiry(self):
        self.client.force_authenticate(user=self.owner1)

        # Weekly update validation (5..240 chars)
        short_res = self.client.post(reverse("owner-updates"), {"message": "Hi"}, format="json")
        self.assertEqual(short_res.status_code, status.HTTP_400_BAD_REQUEST)

        ok_res = self.client.post(
            reverse("owner-updates"),
            {"message": "RO water filter serviced across all floors today."},
            format="json",
        )
        self.assertEqual(ok_res.status_code, status.HTTP_201_CREATED)

        # Settings preference persists
        settings_res = self.client.patch(
            reverse("owner-settings"), {"notifications_enabled": False}, format="json"
        )
        self.assertEqual(settings_res.status_code, status.HTTP_200_OK)
        self.assertFalse(settings_res.data["notifications_enabled"])

        # Contact inquiry persists all fields including phone
        self.client.force_authenticate(user=None)
        contact_res = self.client.post(
            reverse("contact-inquiry"),
            {
                "name": "Priya Sharma",
                "email": "priya@example.com",
                "phone": "9845012345",
                "kind": "Booking support",
                "message": "Need help checking availability for next month.",
            },
            format="json",
        )
        self.assertEqual(contact_res.status_code, status.HTTP_201_CREATED)
        inquiry = ContactInquiry.objects.get(id=contact_res.data["id"])
        self.assertEqual(inquiry.phone, "+919845012345")
        self.assertEqual(inquiry.kind, "Booking support")
