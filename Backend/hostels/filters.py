"""Filters for public hostel discovery."""

import django_filters
from hostels.models import AccommodationType, Hostel, StayDuration


class PublicHostelFilter(django_filters.FilterSet):
    city = django_filters.CharFilter(field_name="city", lookup_expr="icontains")
    accommodation = django_filters.ChoiceFilter(
        field_name="accommodation_type",
        choices=AccommodationType.choices,
    )
    stay_duration = django_filters.ChoiceFilter(
        choices=StayDuration.choices,
        method="filter_stay_duration",
    )

    class Meta:
        model = Hostel
        fields = ["city", "accommodation", "stay_duration"]

    def filter_stay_duration(self, queryset, name, value):
        if value == StayDuration.MONTHLY:
            return queryset.filter(supports_monthly_stay=True)
        if value == StayDuration.SHORT:
            return queryset.filter(supports_short_stay=True)
        return queryset
