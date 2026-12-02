"""Optional development-only command to seed sample verified hostels."""

from decimal import Decimal
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from hostels.models import (
    AccommodationType,
    Facility,
    Floor,
    FoodMenu,
    Hostel,
    Room,
    VerificationStatus,
)
from users.models import User, UserRole


SAMPLE_MENU = [
    ("Idli, sambar & fruit", "Rice, dal, roti & seasonal sabzi", "Paneer curry, rice & salad"),
    ("Poha, curd & tea", "Jeera rice, rajma & salad", "Roti, mixed vegetables & dal"),
    ("Upma, chutney & fruit", "Rice, chana masala & roti", "Vegetable pulao, raita & soup"),
    ("Aloo paratha & curd", "Rice, sambar & seasonal sabzi", "Roti, dal makhani & salad"),
    ("Dosa, sambar & fruit", "Rice, chole & roti", "Paneer pulao, raita & salad"),
    ("Puri, bhaji & tea", "Veg biryani, raita & salad", "Roti, dal & sautéed vegetables"),
    ("Pancakes, fruit & milk", "Rice, paneer curry & roti", "Khichdi, papad & curd"),
]


class Command(BaseCommand):
    help = "Seed deterministic sample development hostels (DEBUG mode only)."

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("seed_dev_data may only be run when DJANGO_DEBUG=True.")

        owner, created = User.objects.get_or_create(
            email="demo.owner@srisadan.local",
            defaults={
                "full_name": "Raghavendra Rao",
                "phone": "+919876543210",
                "role": UserRole.OWNER,
                "is_email_verified": True,
                "is_active": True,
            },
        )
        if created:
            owner.set_unusable_password()
            owner.save()

        facilities = {f.title: f for f in Facility.objects.all()}
        samples = [
            {
                "slug": "the-palm-residency",
                "name": "The Palm Residency",
                "city": "Bengaluru",
                "locality": "Indiranagar",
                "accommodation_type": AccommodationType.CO_LIVING,
                "starting_monthly_rent": Decimal("8500.00"),
                "address": "12, 6th Main Road, Indiranagar, Bengaluru 560038",
                "state": "Karnataka",
                "district": "Bengaluru Urban",
                "pincode": "560038",
                "has_lift": True,
                "description": "A bright, thoughtfully managed stay near Indiranagar Metro, with fresh meals, secure access, and calm shared spaces for work and rest.",
                "facilities": ["Free Wi-Fi", "Delicious Food", "CCTV Security", "Power Backup", "Washing Machines"],
            },
            {
                "slug": "safa-womens-living",
                "name": "Safa Women's Living",
                "city": "Hyderabad",
                "locality": "Madhapur",
                "accommodation_type": AccommodationType.GIRLS,
                "starting_monthly_rent": Decimal("11500.00"),
                "address": "48, Kavuri Hills, Madhapur, Hyderabad 500081",
                "state": "Telangana",
                "district": "Rangareddy",
                "pincode": "500081",
                "has_lift": True,
                "description": "A secure, welcoming stay close to Hyderabad's work and study districts, with attentive staff and generous common areas.",
                "facilities": ["CCTV Security", "Attached Bathroom", "Free Wi-Fi", "Power Backup", "RO Water"],
            },
            {
                "slug": "maple-house-living",
                "name": "Maple House Living",
                "city": "Bengaluru",
                "locality": "Koramangala",
                "accommodation_type": AccommodationType.BOYS,
                "starting_monthly_rent": Decimal("9800.00"),
                "address": "22, 4th Block, Koramangala, Bengaluru 560034",
                "state": "Karnataka",
                "district": "Bengaluru Urban",
                "pincode": "560034",
                "has_lift": True,
                "description": "A friendly, well-connected residence with comfortable sharing rooms, home-style meals, and a helpful on-site team.",
                "facilities": ["Free Wi-Fi", "Comfortable Rooms", "RO Water", "Common TV Hall", "CCTV Security"],
            },
        ]

        for idx, item in enumerate(samples):
            item_owner = owner
            if idx > 0:
                extra_email = f"demo.owner{idx + 1}@srisadan.local"
                item_owner, extra_created = User.objects.get_or_create(
                    email=extra_email,
                    defaults={
                        "full_name": f"Partner Owner {idx + 1}",
                        "phone": f"+91987654321{idx}",
                        "role": UserRole.OWNER,
                        "is_email_verified": True,
                        "is_active": True,
                    },
                )
                if extra_created:
                    item_owner.set_unusable_password()
                    item_owner.save()

            hostel, h_created = Hostel.objects.get_or_create(
                slug=item["slug"],
                defaults={
                    "owner": item_owner,
                    "owner_contact_name": item_owner.full_name,
                    "contact_phone": item_owner.phone,
                    "contact_email": item_owner.email,
                    "name": item["name"],
                    "city": item["city"],
                    "locality": item["locality"],
                    "accommodation_type": item["accommodation_type"],
                    "starting_monthly_rent": item["starting_monthly_rent"],
                    "address": item["address"],
                    "state": item["state"],
                    "district": item["district"],
                    "pincode": item["pincode"],
                    "has_lift": item["has_lift"],
                    "description": item["description"],
                    "verification_status": VerificationStatus.APPROVED,
                    "is_active": True,
                    "verified_at": timezone.now(),
                    "food_note": "Fresh, homestyle meals are served daily.",
                },
            )
            if h_created:
                hostel.facilities.set([facilities[t] for t in item["facilities"] if t in facilities])
                f1 = Floor.objects.create(hostel=hostel, number=1, label="First floor")
                f2 = Floor.objects.create(hostel=hostel, number=2, label="Second floor")
                Room.objects.create(
                    hostel=hostel,
                    floor=f1,
                    room_number="101",
                    sharing=4,
                    total_beds=4,
                    filled_beds=2,
                    monthly_rent=item["starting_monthly_rent"],
                    features=["Personal storage", "Study desk", "Fan"],
                )
                Room.objects.create(
                    hostel=hostel,
                    floor=f2,
                    room_number="201",
                    sharing=2,
                    total_beds=2,
                    filled_beds=1,
                    monthly_rent=item["starting_monthly_rent"] + Decimal("4500.00"),
                    features=["Attached bath", "Study desk", "Balcony"],
                )
                for day_idx, (morning, afternoon, night) in enumerate(SAMPLE_MENU):
                    FoodMenu.objects.create(
                        hostel=hostel,
                        day_of_week=day_idx,
                        morning=morning,
                        afternoon=afternoon,
                        night=night,
                    )

        self.stdout.write(self.style.SUCCESS("Development sample hostels ensured (unusable passwords on demo owners)."))
