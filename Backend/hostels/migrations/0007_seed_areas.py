# Generated manually for initial Area catalog seeding and backfill from existing Hostels.

from django.db import migrations


INITIAL_CITY_AREAS = {
    "Hyderabad": [
        "HITEC City",
        "KPHB",
        "Kukatpally",
        "Madhapur",
        "Gachibowli",
        "Kondapur",
        "Ameerpet",
        "Miyapur",
    ],
    "Bengaluru": [
        "Indiranagar",
        "Koramangala",
        "BTM Layout",
        "HSR Layout",
        "Whitefield",
        "Electronic City",
    ],
    "Pune": [
        "Viman Nagar",
        "Hinjewadi",
        "Kothrud",
        "Baner",
        "Wakad",
    ],
    "Chennai": [
        "Adyar",
        "Velachery",
        "OMR",
        "T. Nagar",
    ],
    "Mumbai": [
        "Andheri West",
        "Powai",
        "Bandra",
    ],
    "Delhi": [
        "North Campus",
        "South Extension",
        "Karol Bagh",
    ],
}


def _normalize(value: str) -> str:
    return " ".join((value or "").split()).casefold()


def seed_areas(apps, schema_editor):
    Area = apps.get_model("hostels", "Area")
    Hostel = apps.get_model("hostels", "Hostel")

    def ensure_area(city: str, name: str):
        clean_city = " ".join((city or "").split())
        clean_name = " ".join((name or "").split())
        if not clean_city or not clean_name:
            return
        norm_city = _normalize(clean_city)
        norm_name = _normalize(clean_name)
        Area.objects.get_or_create(
            normalized_city=norm_city,
            normalized_name=norm_name,
            defaults={
                "city": clean_city,
                "name": clean_name,
            },
        )

    for city, names in INITIAL_CITY_AREAS.items():
        for name in names:
            ensure_area(city, name)

    for hostel in Hostel.objects.all().only("city", "locality"):
        ensure_area(hostel.city, hostel.locality)


def unseed_areas(apps, schema_editor):
    Area = apps.get_model("hostels", "Area")
    Area.objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ("hostels", "0006_area_room_daily_rent_room_supports_monthly_stay_and_more"),
    ]

    operations = [
        migrations.RunPython(seed_areas, reverse_code=unseed_areas),
    ]
