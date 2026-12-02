"""Filters for public hostel discovery."""

import django_filters
from hostels.models import AccommodationType, Hostel


class PublicHostelFilter(django_filters.FilterSet):
    city = django_filters.CharFilter(field_name="city", lookup_expr="icontains")
    accommodation = django_filters.ChoiceFilter(
        field_name="accommodation_type",
        choices=AccommodationType.choices,
    )

    class Meta:
        model = Hostel
        fields = ["city", "accommodation"]
