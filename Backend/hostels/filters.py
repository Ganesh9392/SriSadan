"""Filters for public hostel discovery."""

import django_filters
from django.db.models import DecimalField
from hostels.models import AccommodationType, Hostel, StayDuration


class PublicHostelFilter(django_filters.FilterSet):
    city = django_filters.CharFilter(method="filter_city")
    locality = django_filters.CharFilter(method="filter_locality")
    area = django_filters.CharFilter(method="filter_locality")
    accommodation = django_filters.ChoiceFilter(
        field_name="accommodation_type",
        choices=AccommodationType.choices,
    )
    stay_duration = django_filters.ChoiceFilter(
        choices=StayDuration.choices,
        method="filter_stay_duration",
    )
    min_monthly_rent = django_filters.NumberFilter(
        field_name="effective_monthly_rent",
        lookup_expr="gte",
    )
    max_monthly_rent = django_filters.NumberFilter(
        field_name="effective_monthly_rent",
        lookup_expr="lte",
    )
    min_daily_rent = django_filters.NumberFilter(
        field_name="min_room_daily_rent",
        lookup_expr="gte",
    )
    max_daily_rent = django_filters.NumberFilter(
        field_name="min_room_daily_rent",
        lookup_expr="lte",
    )

    class Meta:
        model = Hostel
        fields = [
            "city",
            "locality",
            "area",
            "accommodation",
            "stay_duration",
            "min_monthly_rent",
            "max_monthly_rent",
            "min_daily_rent",
            "max_daily_rent",
        ]

    def filter_city(self, queryset, name, value):
        cleaned = " ".join((value or "").split())
        if not cleaned:
            return queryset
        return queryset.filter(city__icontains=cleaned)

    def filter_locality(self, queryset, name, value):
        cleaned = " ".join((value or "").split())
        if not cleaned:
            return queryset
        return queryset.filter(locality__iexact=cleaned)

    def filter_stay_duration(self, queryset, name, value):
        if value == StayDuration.MONTHLY:
            return queryset.filter(supports_monthly_stay=True)
        if value == StayDuration.SHORT:
            return queryset.filter(supports_short_stay=True)
        return queryset
