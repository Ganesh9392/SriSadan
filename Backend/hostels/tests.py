"""Comprehensive hostel onboarding, discovery, authorization, room, occupancy, media, and report tests."""

from decimal import Decimal
from io import BytesIO
from pathlib import Path
import threading
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TransactionTestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from bookings.models import Booking, BookingStatus
from hostels.models import (
    AccommodationType,
    Facility,
    Floor,
    Hostel,
    HostelPhoto,
    Room,
    VerificationStatus,
)
from users.models import User, UserRole


def _make_test_image(name="photo.png", fmt="PNG", size=(120, 120), color=(30, 80, 160)) -> SimpleUploadedFile:
    buf = BytesIO()
    img = Image.new("RGB", size, color)
    img.save(buf, format=fmt)
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type=f"image/{fmt.lower()}")


class HostelAndOwnerTests(APITestCase):
    def setUp(self):
        self.resident = User.objects.create_user(
            email="resident@example.com",
            phone="+919820000001",
            full_name="Resident User",
            password="StrongPassword!123",
            role=UserRole.RESIDENT,
            is_email_verified=True,
        )
        self.owner1 = User.objects.create_user(
            email="owner1@example.com",
            phone="+919820000002",
            full_name="Owner One",
            password="StrongPassword!123",
            role=UserRole.OWNER,
            is_email_verified=True,
        )
        self.owner2 = User.objects.create_user(
            email="owner2@example.com",
            phone="+919820000003",
            full_name="Owner Two",
            password="StrongPassword!123",
            role=UserRole.OWNER,
            is_email_verified=True,
        )

    def test_hostel_onboarding_visibility_and_reverification_policy(self):
        # Guest & resident cannot submit hostel onboarding or access owner workspace
        self.assertEqual(self.client.get(reverse("owner-dashboard")).status_code, status.HTTP_401_UNAUTHORIZED)
        self.client.force_authenticate(user=self.resident)
        self.assertEqual(self.client.get(reverse("owner-dashboard")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.post(reverse("hostel-apply"), {}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Owner 1 submits full /list-your-hostel payload
        self.client.force_authenticate(user=self.owner1)
        apply_res = self.client.post(
            reverse("hostel-apply"),
            {
                "owner_contact_name": "Raghavendra Rao",
                "contact_phone": "9820000002",
                "name": "Sri Lakshmi PG",
                "city": "Hyderabad",
                "locality": "Madhapur",
                "accommodation_type": AccommodationType.GIRLS,
                "starting_monthly_rent": "11500.00",
                "address": "Plot 44, Kavuri Hills, Madhapur, Hyderabad 500081",
            },
            format="json",
        )
        self.assertEqual(apply_res.status_code, status.HTTP_201_CREATED)
        hostel_id = apply_res.data["id"]
        self.assertEqual(apply_res.data["verification_status"], "pending")
        self.assertEqual(apply_res.data["owner_contact_name"], "Raghavendra Rao")
        self.assertEqual(apply_res.data["contact_phone"], "+919820000002")

        # Pending hostel is excluded from public discovery, cities, featured, and detail
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get(reverse("hostel-list")).data["count"], 0)
        self.assertEqual(self.client.get(reverse("hostel-featured")).data["results"], [])
        self.assertEqual(self.client.get(reverse("hostel-cities")).data["cities"], [])
        self.assertEqual(self.client.get(reverse("hostel-detail", kwargs={"id": hostel_id})).status_code, status.HTTP_404_NOT_FOUND)

        # Owner cannot approve their own hostel via PATCH
        self.client.force_authenticate(user=self.owner1)
        self.client.patch(
            reverse("owner-profile"),
            {"verification_status": "approved", "description": "Updated description"},
            format="json",
        )
        hostel = Hostel.objects.get(id=hostel_id)
        self.assertEqual(hostel.verification_status, VerificationStatus.PENDING)

        # Owner can preview their pending hostel
        preview_res = self.client.get(reverse("owner-preview"))
        self.assertEqual(preview_res.status_code, status.HTTP_200_OK)
        self.assertTrue(preview_res.data["is_owner_preview"])

        # Admin approves hostel -> appears publicly
        hostel.verification_status = VerificationStatus.APPROVED
        hostel.verified_at = timezone.now()
        hostel.save(update_fields=["verification_status", "verified_at"])

        self.client.force_authenticate(user=None)
        list_res = self.client.get(reverse("hostel-list"))
        self.assertEqual(list_res.data["count"], 1)
        self.assertEqual(self.client.get(reverse("hostel-cities")).data["cities"], ["Hyderabad"])

        # Non-sensitive update keeps approved status
        self.client.force_authenticate(user=self.owner1)
        non_sens = self.client.patch(
            reverse("owner-profile"),
            {"description": "Calm and welcoming PG stay.", "supports_short_stay": True},
            format="json",
        )
        self.assertEqual(non_sens.status_code, status.HTTP_200_OK)
        self.assertFalse(non_sens.data["reverification_triggered"])
        self.assertEqual(non_sens.data["verification_status"], "approved")
        self.assertTrue(non_sens.data["supports_short_stay"])

        # Sensitive identity/address update resets to pending verification
        sens = self.client.patch(
            reverse("owner-profile"),
            {"name": "Completely Renamed PG"},
            format="json",
        )
        self.assertEqual(sens.status_code, status.HTTP_200_OK)
        self.assertTrue(sens.data["reverification_triggered"])
        self.assertEqual(sens.data["verification_status"], "pending")
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get(reverse("hostel-list")).data["count"], 0)

    def test_discovery_filtering_sorting_and_pagination(self):
        h1 = Hostel.objects.create(
            owner=self.owner1,
            owner_contact_name="Owner One",
            contact_phone="+919820000002",
            name="Budget Boys Stay",
            slug="budget-boys-stay",
            city="Bengaluru",
            locality="BTM",
            address="100 Feet Road, BTM Layout, Bengaluru",
            accommodation_type=AccommodationType.BOYS,
            starting_monthly_rent=Decimal("7500.00"),
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
        )
        h2 = Hostel.objects.create(
            owner=self.owner2,
            owner_contact_name="Owner Two",
            contact_phone="+919820000003",
            name="Premium Girls Living",
            slug="premium-girls-living",
            city="Hyderabad",
            locality="Gachibowli",
            address="Financial District, Gachibowli, Hyderabad",
            accommodation_type=AccommodationType.GIRLS,
            starting_monthly_rent=Decimal("14000.00"),
            supports_short_stay=True,
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
        )

        res_city = self.client.get(reverse("hostel-list"), {"city": "Hyderabad", "accommodation": "Girls"})
        self.assertEqual(res_city.status_code, status.HTTP_200_OK)
        self.assertEqual([r["id"] for r in res_city.data["results"]], [str(h2.id)])

        res_monthly = self.client.get(reverse("hostel-list"), {"stay_duration": "Monthly Stay"})
        self.assertEqual(res_monthly.status_code, status.HTTP_200_OK)
        self.assertEqual({r["id"] for r in res_monthly.data["results"]}, {str(h1.id), str(h2.id)})

        res_short = self.client.get(reverse("hostel-list"), {"stay_duration": "Short Stay"})
        self.assertEqual(res_short.status_code, status.HTTP_200_OK)
        self.assertEqual([r["id"] for r in res_short.data["results"]], [str(h2.id)])

        res_sort_asc = self.client.get(reverse("hostel-list"), {"ordering": "monthly_rent"})
        self.assertEqual([r["id"] for r in res_sort_asc.data["results"]], [str(h1.id), str(h2.id)])

    def test_floors_rooms_occupancy_cross_owner_isolation_and_csv_escaping(self):
        h1 = Hostel.objects.create(
            owner=self.owner1,
            owner_contact_name="Owner One",
            contact_phone="+919820000002",
            name="Owner One Stay",
            slug="owner-one-stay",
            city="Bengaluru",
            locality="Indiranagar",
            address="12 Main Road, Indiranagar, Bengaluru",
            accommodation_type=AccommodationType.CO_LIVING,
            starting_monthly_rent=Decimal("10000.00"),
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
        )
        h2 = Hostel.objects.create(
            owner=self.owner2,
            owner_contact_name="Owner Two",
            contact_phone="+919820000003",
            name="Owner Two Stay",
            slug="owner-two-stay",
            city="Chennai",
            locality="Adyar",
            address="5 Beach Road, Adyar, Chennai",
            accommodation_type=AccommodationType.BOYS,
            starting_monthly_rent=Decimal("9000.00"),
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
        )

        self.client.force_authenticate(user=self.owner1)
        f1 = self.client.post(reverse("owner-floors"), {"number": 1}, format="json")
        self.assertEqual(f1.status_code, status.HTTP_201_CREATED)
        floor_id = f1.data["id"]

        # Duplicate floor rejected
        dup_floor = self.client.post(reverse("owner-floors"), {"number": 1}, format="json")
        self.assertEqual(dup_floor.status_code, status.HTTP_400_BAD_REQUEST)

        # Create room with formula-like number to test CSV escaping too
        r1 = self.client.post(
            reverse("owner-rooms"),
            {
                "floor_id": floor_id,
                "room_number": "=CMD|101",
                "sharing": 2,
                "total_beds": 2,
                "filled_beds": 0,
                "monthly_rent": "15000.00",
            },
            format="json",
        )
        self.assertEqual(r1.status_code, status.HTTP_201_CREATED)
        room_id = r1.data["id"]

        # Duplicate room rejected
        dup_room = self.client.post(
            reverse("owner-rooms"),
            {
                "floor_id": floor_id,
                "room_number": "=CMD|101",
                "sharing": 4,
                "total_beds": 4,
                "monthly_rent": "10000.00",
            },
            format="json",
        )
        self.assertEqual(dup_room.status_code, status.HTTP_400_BAD_REQUEST)

        # Cannot delete floor with rooms
        del_floor = self.client.delete(reverse("owner-floor-detail", kwargs={"id": floor_id}))
        self.assertEqual(del_floor.status_code, status.HTTP_409_CONFLICT)

        # Occupancy increment & bounds
        inc1 = self.client.patch(reverse("owner-room-occupancy", kwargs={"id": room_id}), {"delta": 1}, format="json")
        self.assertEqual(inc1.status_code, status.HTTP_200_OK)
        self.assertEqual(inc1.data["filled_beds"], 1)
        self.assertEqual(inc1.data["available_beds"], 1)

        # Cannot delete room with occupied beds
        del_room = self.client.delete(reverse("owner-room-detail", kwargs={"id": room_id}))
        self.assertEqual(del_room.status_code, status.HTTP_409_CONFLICT)

        inc2 = self.client.patch(reverse("owner-room-occupancy", kwargs={"id": room_id}), {"delta": 1}, format="json")
        self.assertEqual(inc2.data["filled_beds"], 2)

        over_cap = self.client.patch(reverse("owner-room-occupancy", kwargs={"id": room_id}), {"delta": 1}, format="json")
        self.assertEqual(over_cap.status_code, status.HTTP_409_CONFLICT)

        # Cross-owner isolation: Owner 2 cannot view/update/delete Owner 1's room
        self.client.force_authenticate(user=self.owner2)
        self.assertEqual(
            self.client.patch(
                reverse("owner-room-occupancy", kwargs={"id": room_id}), {"delta": -1}, format="json"
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.patch(
                reverse("owner-room-detail", kwargs={"id": room_id}), {"monthly_rent": "5000.00"}, format="json"
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )

        # Owner 1 CSV export isolates own hostel and neutralizes leading '='
        self.client.force_authenticate(user=self.owner1)
        csv_res = self.client.get(reverse("owner-reports-export"))
        self.assertEqual(csv_res.status_code, status.HTTP_200_OK)
        csv_text = csv_res.content.decode("utf-8")
        self.assertIn("'=CMD|101", csv_text)
        self.assertNotIn("Owner Two Stay", csv_text)

    def test_facilities_food_menu_and_image_upload_authorization(self):
        hostel = Hostel.objects.create(
            owner=self.owner1,
            owner_contact_name="Owner One",
            contact_phone="+919820000002",
            name="Media Test Stay",
            slug="media-test-stay",
            city="Pune",
            locality="Baner",
            address="10 Baner Road, Pune 411045",
            accommodation_type=AccommodationType.CO_LIVING,
            starting_monthly_rent=Decimal("9500.00"),
            verification_status=VerificationStatus.PENDING,
            is_active=True,
        )

        self.client.force_authenticate(user=self.owner1)

        # Update facilities (including deduplication and canonical Food / Dining)
        wifi = Facility.objects.get(title="Free Wi-Fi")
        food = Facility.objects.get(title="Food / Dining")
        fac_res = self.client.put(
            reverse("owner-facilities"),
            {"facility_ids": [str(wifi.id), str(food.id), str(wifi.id)]},
            format="json",
        )
        self.assertEqual(fac_res.status_code, status.HTTP_200_OK)
        self.assertEqual(set(fac_res.data["selected_ids"]), {str(wifi.id), str(food.id)})
        self.assertEqual(len(fac_res.data["selected_ids"]), 2)

        # Update food menu
        menu_res = self.client.put(
            reverse("owner-food-menu"),
            {
                "food_note": "Jain options available on request.",
                "meal_timings": {"morning": "7:00-9:00", "afternoon": "12:30-2:00", "night": "7:30-9:00"},
                "menu": [
                    {"day_of_week": i, "morning": f"Breakfast {i}", "afternoon": f"Lunch {i}", "night": f"Dinner {i}"}
                    for i in range(7)
                ],
            },
            format="json",
        )
        self.assertEqual(menu_res.status_code, status.HTTP_200_OK)
        self.assertEqual(menu_res.data["food_note"], "Jain options available on request.")

        # Reject invalid image file
        bad_img = SimpleUploadedFile("fake.jpg", b"not-an-image", content_type="image/jpeg")
        bad_upload = self.client.post(
            reverse("owner-photos"),
            {"title": "Fake", "category": "Rooms", "image": bad_img},
            format="multipart",
        )
        self.assertEqual(bad_upload.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid image upload on PENDING hostel
        valid_img = _make_test_image()
        good_upload = self.client.post(
            reverse("owner-photos"),
            {"title": "Twin Room", "category": "Rooms", "image": valid_img},
            format="multipart",
        )
        self.assertEqual(good_upload.status_code, status.HTTP_201_CREATED)
        signed_url = good_upload.data["image"]
        photo_id = good_upload.data["id"]

        # Extract relative path without token
        path_only = signed_url.split("?")[0].replace("http://testserver", "")

        # Unauthenticated request without token is rejected for pending hostel media
        self.client.force_authenticate(user=None)
        unauth_media = self.client.get(path_only)
        self.assertEqual(unauth_media.status_code, status.HTTP_403_FORBIDDEN)

        # Owner 2 cannot view or delete Owner 1's photo
        self.client.force_authenticate(user=self.owner2)
        self.assertEqual(self.client.get(path_only).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.delete(reverse("owner-photo-delete", kwargs={"id": photo_id})).status_code, status.HTTP_404_NOT_FOUND)

        # Signed URL works for owner preview <img>
        self.client.force_authenticate(user=None)
        signed_path = "/" + signed_url.split("http://testserver/", 1)[-1]
        signed_res = self.client.get(signed_path)
        self.assertEqual(signed_res.status_code, status.HTTP_200_OK)

        # Owner deletes photo
        self.client.force_authenticate(user=self.owner1)
        del_res = self.client.delete(reverse("owner-photo-delete", kwargs={"id": photo_id}))
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(HostelPhoto.objects.filter(id=photo_id).exists())

        # New photo categories & public listing reflection after approval
        for cat in ("CCTV Security", "Washrooms", "Hall / Common Area", "Terrace / Other Areas", "Hostel Building"):
            res = self.client.post(
                reverse("owner-photos"),
                {"title": f"{cat} Shot", "category": cat, "image": _make_test_image()},
                format="multipart",
            )
            self.assertEqual(res.status_code, status.HTTP_201_CREATED)
            self.assertEqual(res.data["category"], cat)

        hostel.verification_status = VerificationStatus.APPROVED
        hostel.save(update_fields=["verification_status"])
        self.client.force_authenticate(user=None)
        pub_photos = self.client.get(reverse("hostel-photos", kwargs={"id": hostel.id}), {"category": "CCTV Security"})
        self.assertEqual(pub_photos.status_code, status.HTTP_200_OK)
        self.assertEqual(len(pub_photos.data["results"]), 1)
        pub_list = self.client.get(reverse("hostel-list"))
        self.assertTrue(pub_list.data["results"][0]["cover_image"])


class ConcurrentOccupancyTests(TransactionTestCase):
    """Verify SQLite-compatible conditional updates prevent lost updates and over-capacity under concurrency."""

    def test_concurrent_occupancy_increments_cannot_exceed_capacity(self):
        owner = User.objects.create_user(
            email="conc_owner@example.com",
            phone="+919830000001",
            full_name="Concurrent Owner",
            password="StrongPassword!123",
            role=UserRole.OWNER,
            is_email_verified=True,
        )
        hostel = Hostel.objects.create(
            owner=owner,
            owner_contact_name="Concurrent Owner",
            contact_phone="+919830000001",
            name="Concurrent Stay",
            slug="concurrent-stay",
            city="Bengaluru",
            locality="HSR",
            address="27th Main HSR Layout Bengaluru",
            accommodation_type=AccommodationType.CO_LIVING,
            starting_monthly_rent=Decimal("11000.00"),
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
        )
        floor = Floor.objects.create(hostel=hostel, number=1)
        room = Room.objects.create(
            hostel=hostel,
            floor=floor,
            room_number="101",
            sharing=2,
            total_beds=2,
            filled_beds=1,
            monthly_rent=Decimal("12000.00"),
        )

        url = reverse("owner-room-occupancy", kwargs={"id": room.id})
        results = []
        barrier = threading.Barrier(2)

        def worker():
            from django.db import connections

            client = APIClient()
            client.force_authenticate(user=owner)
            barrier.wait(timeout=5)
            res = client.patch(url, {"delta": 1}, format="json")
            results.append(res.status_code)
            connections.close_all()

        t1 = threading.Thread(target=worker)
        t2 = threading.Thread(target=worker)
        t1.start()
        t2.start()
        t1.join(timeout=10)
        t2.join(timeout=10)

        self.assertEqual(sorted(results), [status.HTTP_200_OK, status.HTTP_409_CONFLICT])
        room.refresh_from_db()
        self.assertEqual(room.filled_beds, 2)

    def test_concurrent_occupancy_increments_do_not_lose_updates(self):
        owner = User.objects.create_user(
            email="conc_owner2@example.com",
            phone="+919830000002",
            full_name="Concurrent Owner Two",
            password="StrongPassword!123",
            role=UserRole.OWNER,
            is_email_verified=True,
        )
        hostel = Hostel.objects.create(
            owner=owner,
            owner_contact_name="Concurrent Owner Two",
            contact_phone="+919830000002",
            name="Concurrent Stay Two",
            slug="concurrent-stay-two",
            city="Bengaluru",
            locality="HSR",
            address="28th Main HSR Layout Bengaluru",
            accommodation_type=AccommodationType.CO_LIVING,
            starting_monthly_rent=Decimal("11000.00"),
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
        )
        floor = Floor.objects.create(hostel=hostel, number=1)
        room = Room.objects.create(
            hostel=hostel,
            floor=floor,
            room_number="102",
            sharing=5,
            total_beds=5,
            filled_beds=0,
            monthly_rent=Decimal("12000.00"),
        )

        url = reverse("owner-room-occupancy", kwargs={"id": room.id})
        results = []
        barrier = threading.Barrier(3)

        def worker():
            from django.db import connections

            client = APIClient()
            client.force_authenticate(user=owner)
            barrier.wait(timeout=5)
            res = client.patch(url, {"delta": 1}, format="json")
            results.append(res.status_code)
            connections.close_all()

        threads = [threading.Thread(target=worker) for _ in range(3)]
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=10)

        self.assertEqual(results, [status.HTTP_200_OK, status.HTTP_200_OK, status.HTTP_200_OK])
        room.refresh_from_db()
        self.assertEqual(room.filled_beds, 3)


class AreaAndShortStayRoomTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            email="area_owner@example.com",
            phone="+919840000001",
            full_name="Area Owner",
            password="StrongPassword!123",
            role=UserRole.OWNER,
            is_email_verified=True,
        )

    def test_areas_catalog_custom_locality_deduplication_and_filtering(self):
        # Seeded Hyderabad areas available out of the box
        hyd_res = self.client.get(reverse("hostel-areas"), {"city": "Hyderabad"})
        self.assertEqual(hyd_res.status_code, status.HTTP_200_OK)
        for sample in ("HITEC City", "KPHB", "Madhapur", "Gachibowli"):
            self.assertIn(sample, hyd_res.data["areas"])

        # Owner creates hostel with a custom locality ("Banjara Hills")
        self.client.force_authenticate(user=self.owner)
        apply_res = self.client.post(
            reverse("hostel-apply"),
            {
                "owner_contact_name": "Area Owner",
                "contact_phone": "9840000001",
                "name": "Banjara Residency",
                "city": "hyderabad",
                "locality": "Banjara Hills",
                "accommodation_type": AccommodationType.CO_LIVING,
                "starting_monthly_rent": "11000.00",
                "address": "Road No 12, Banjara Hills, Hyderabad 500034",
            },
            format="json",
        )
        self.assertEqual(apply_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(apply_res.data["city"], "Hyderabad")
        self.assertEqual(apply_res.data["locality"], "Banjara Hills")

        # Updating locality with different casing deduplicates against existing Area
        patch_res = self.client.patch(
            reverse("owner-profile"),
            {"locality": "banjara   hills"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["locality"], "Banjara Hills")

        # Approve hostel and verify customer area dropdown & locality filtering
        hostel = Hostel.objects.get(id=apply_res.data["id"])
        hostel.verification_status = VerificationStatus.APPROVED
        hostel.verified_at = timezone.now()
        hostel.save(update_fields=["verification_status", "verified_at"])

        self.client.force_authenticate(user=None)
        areas_after = self.client.get(reverse("hostel-areas"), {"city": "Hyderabad"})
        self.assertIn("Banjara Hills", areas_after.data["areas"])
        self.assertEqual(
            [a.lower() for a in areas_after.data["areas"]].count("banjara hills"),
            1,
        )

        match_res = self.client.get(
            reverse("hostel-list"),
            {"city": "Hyderabad", "locality": "banjara hills"},
        )
        self.assertEqual(match_res.data["count"], 1)

        miss_res = self.client.get(
            reverse("hostel-list"),
            {"city": "Hyderabad", "locality": "KPHB"},
        )
        self.assertEqual(miss_res.data["count"], 0)

    def test_room_short_stay_daily_pricing_validation_and_public_summary(self):
        hostel = Hostel.objects.create(
            owner=self.owner,
            owner_contact_name="Area Owner",
            contact_phone="+919840000001",
            name="Dual Stay Residency",
            slug="dual-stay-residency",
            city="Hyderabad",
            locality="Madhapur",
            address="Plot 55, Madhapur, Hyderabad 500081",
            accommodation_type=AccommodationType.CO_LIVING,
            starting_monthly_rent=Decimal("9000.00"),
            supports_monthly_stay=True,
            supports_short_stay=True,
            verification_status=VerificationStatus.APPROVED,
            is_active=True,
        )
        self.client.force_authenticate(user=self.owner)
        floor = self.client.post(reverse("owner-floors"), {"number": 1}, format="json").data

        # Enabling short stay without daily_rent fails validation
        bad_room = self.client.post(
            reverse("owner-rooms"),
            {
                "floor_id": floor["id"],
                "room_number": "101",
                "sharing": 2,
                "total_beds": 2,
                "monthly_rent": "12000.00",
                "supports_monthly_stay": True,
                "supports_short_stay": True,
            },
            format="json",
        )
        self.assertEqual(bad_room.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid room with both monthly and daily rent
        good_room = self.client.post(
            reverse("owner-rooms"),
            {
                "floor_id": floor["id"],
                "room_number": "101",
                "sharing": 2,
                "total_beds": 2,
                "monthly_rent": "12000.00",
                "daily_rent": "1000.00",
                "supports_monthly_stay": True,
                "supports_short_stay": True,
            },
            format="json",
        )
        self.assertEqual(good_room.status_code, status.HTTP_201_CREATED)

        # Monthly-only room
        self.client.post(
            reverse("owner-rooms"),
            {
                "floor_id": floor["id"],
                "room_number": "102",
                "sharing": 4,
                "total_beds": 4,
                "monthly_rent": "8000.00",
                "supports_monthly_stay": True,
                "supports_short_stay": False,
            },
            format="json",
        )

        self.client.force_authenticate(user=None)
        rooms_short = self.client.get(
            reverse("hostel-rooms", kwargs={"id": hostel.id}),
            {"stay_duration": "Short Stay"},
        )
        self.assertEqual(rooms_short.status_code, status.HTTP_200_OK)
        self.assertEqual(len(rooms_short.data["results"]), 1)
        self.assertEqual(rooms_short.data["results"][0]["sharing"], 2)
        self.assertEqual(rooms_short.data["results"][0]["rent"], "1000.00")
        self.assertEqual(rooms_short.data["results"][0]["price_unit"], "day")

        rooms_monthly = self.client.get(
            reverse("hostel-rooms", kwargs={"id": hostel.id}),
            {"stay_duration": "Monthly Stay"},
        )
        self.assertEqual(len(rooms_monthly.data["results"]), 2)
        self.assertEqual(rooms_monthly.data["results"][0]["price_unit"], "month")
