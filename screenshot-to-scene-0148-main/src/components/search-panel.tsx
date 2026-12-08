import { useEffect, useState } from "react";
import { CalendarDays, MapPin, Search, Users } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { getHostelAreas, getHostelCities } from "@/lib/api/hostels";
import {
  ACCOMMODATION_TYPES,
  STAY_DURATIONS,
  type AccommodationType,
  type StayDuration,
} from "@/lib/stays-data";

export function SearchPanel({
  initialCity = "",
  initialArea = "",
  initialType = "Any",
  initialDuration = "Monthly Stay",
  onSearch,
}: {
  initialCity?: string;
  initialArea?: string;
  initialType?: AccommodationType | "Any";
  initialDuration?: StayDuration;
  onSearch: (
    city: string,
    type: AccommodationType | "Any",
    duration: StayDuration,
    area: string,
  ) => void;
}) {
  const [selectedCity, setSelectedCity] = useState(initialCity);
  const [selectedArea, setSelectedArea] = useState(initialArea);
  const [selectedType, setSelectedType] = useState<AccommodationType | "Any">(initialType);
  const [selectedDuration, setSelectedDuration] = useState<StayDuration>(initialDuration);

  useEffect(() => {
    setSelectedCity(initialCity);
  }, [initialCity]);

  useEffect(() => {
    setSelectedArea(initialArea);
  }, [initialArea]);

  useEffect(() => {
    setSelectedType(initialType);
  }, [initialType]);

  useEffect(() => {
    setSelectedDuration(initialDuration);
  }, [initialDuration]);

  const citiesQuery = useQuery({
    queryKey: ["hostel-cities"],
    queryFn: () => getHostelCities("public"),
    staleTime: 60_000,
  });

  const areasQuery = useQuery({
    queryKey: ["hostel-areas", selectedCity],
    queryFn: () => getHostelAreas(selectedCity, "public"),
    enabled: Boolean(selectedCity.trim()),
    staleTime: 60_000,
  });

  const cities = citiesQuery.data?.cities ?? [];
  const cityOptions =
    selectedCity && !cities.includes(selectedCity) ? [selectedCity, ...cities] : cities;

  const areas = areasQuery.data?.areas ?? [];
  const areaOptions =
    selectedArea && areas.length > 0 && !areas.includes(selectedArea) ? areas : areas;

  useEffect(() => {
    if (!selectedCity.trim()) {
      if (selectedArea) setSelectedArea("");
      return;
    }
    if (areasQuery.data && selectedArea) {
      const stillValid = areasQuery.data.areas.some(
        (area) => area.toLocaleLowerCase() === selectedArea.toLocaleLowerCase(),
      );
      if (!stillValid) {
        setSelectedArea("");
      }
    }
  }, [areasQuery.data, selectedArea, selectedCity]);

  return (
    <form
      className="grid gap-3 rounded-lg border border-border bg-card p-3 shadow-soft sm:grid-cols-2 sm:items-end sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const city = String(data.get("city") ?? selectedCity ?? "");
        const area = String(data.get("area") ?? selectedArea ?? "");
        const value = String(data.get("type") ?? selectedType ?? "Any");
        const rawDuration = String(data.get("duration") ?? selectedDuration ?? "Monthly Stay");
        const duration: StayDuration =
          rawDuration === "Short Stay" ? "Short Stay" : "Monthly Stay";
        onSearch(city, value === "Any" ? "Any" : (value as AccommodationType), duration, area);
      }}
    >
      <label className="grid min-w-0 gap-1.5">
        <span className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
          <MapPin className="size-4 text-brand-gold" /> City
        </span>
        <select
          className="form-control"
          name="city"
          value={selectedCity}
          onChange={(event) => {
            const nextCity = event.target.value;
            setSelectedCity(nextCity);
            setSelectedArea("");
          }}
          aria-label="Choose a city"
        >
          <option value="">All cities</option>
          {cityOptions.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
      </label>
      <label className="grid min-w-0 gap-1.5">
        <span className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
          <MapPin className="size-4 text-brand-gold" /> Area
        </span>
        <select
          className="form-control"
          name="area"
          value={selectedArea}
          disabled={!selectedCity.trim()}
          onChange={(event) => setSelectedArea(event.target.value)}
          aria-label="Choose an area"
        >
          <option value="">{selectedCity.trim() ? "All areas" : "Select city first"}</option>
          {areaOptions.map((area) => (
            <option key={area} value={area}>
              {area}
            </option>
          ))}
        </select>
      </label>
      <label className="grid min-w-0 gap-1.5">
        <span className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
          <Users className="size-4 text-brand-gold" /> Accommodation
        </span>
        <select
          className="form-control"
          name="type"
          value={selectedType}
          onChange={(event) =>
            setSelectedType(
              event.target.value === "Any" ? "Any" : (event.target.value as AccommodationType),
            )
          }
          aria-label="Choose accommodation type"
        >
          <option value="Any">Any type</option>
          {ACCOMMODATION_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </label>
      <label className="grid min-w-0 gap-1.5">
        <span className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
          <CalendarDays className="size-4 text-brand-gold" /> Stay Duration
        </span>
        <select
          className="form-control"
          name="duration"
          value={selectedDuration}
          onChange={(event) =>
            setSelectedDuration(
              event.target.value === "Short Stay" ? "Short Stay" : "Monthly Stay",
            )
          }
          aria-label="Choose stay duration"
        >
          {STAY_DURATIONS.map((duration) => (
            <option key={duration} value={duration}>
              {duration}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" className="h-[2.85rem] w-full gap-2 px-6 lg:w-auto">
        <Search aria-hidden="true" /> Search stays
      </Button>
    </form>
  );
}
