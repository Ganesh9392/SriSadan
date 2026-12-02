# Idempotent data migration seeding the canonical SRI SADAN facility catalog.

from django.db import migrations


CANONICAL_FACILITIES = [
    ("free-wi-fi", "Free Wi-Fi", "Stay connected in your room and shared spaces.", "wifi", 1),
    ("comfortable-rooms", "Comfortable Rooms", "Bright rooms with restful beds and thoughtful storage.", "bed", 2),
    ("attached-bathroom", "Attached Bathroom", "Private, well-maintained washrooms in select rooms.", "bath", 3),
    ("delicious-food", "Delicious Food", "Fresh, homestyle meals prepared every day.", "food", 4),
    ("washing-machines", "Washing Machines", "Convenient laundry facilities for residents.", "laundry", 5),
    ("cctv-security", "CCTV Security", "Monitored common areas and secure entry points.", "camera", 6),
    ("power-backup", "Power Backup", "Backup power helps keep daily routines on track.", "power", 7),
    ("ro-water", "RO Water", "Filtered drinking water available on every floor.", "water", 8),
    ("common-tv-hall", "Common TV Hall", "Relax and connect in the shared lounge.", "tv", 9),
]


def seed_facilities(apps, schema_editor):
    Facility = apps.get_model("hostels", "Facility")
    for slug, title, description, icon, order in CANONICAL_FACILITIES:
        Facility.objects.update_or_create(
            slug=slug,
            defaults={
                "title": title,
                "description": description,
                "icon": icon,
                "display_order": order,
            },
        )


def unseed_facilities(apps, schema_editor):
    Facility = apps.get_model("hostels", "Facility")
    slugs = [row[0] for row in CANONICAL_FACILITIES]
    Facility.objects.filter(slug__in=slugs).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("hostels", "0002_initial"),
    ]

    operations = [
        migrations.RunPython(seed_facilities, reverse_code=unseed_facilities),
    ]
