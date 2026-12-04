import { CalendarDays, MapPin, Search, Users } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { getHostelCities } from "@/lib/api/hostels";
import {
  ACCOMMODATION_TYPES,
  STAY_DURATIONS,
  type AccommodationType,
  type StayDuration,
} from "@/lib/stays-data";

export function SearchPanel({
  initialCity = "",
  initialType = "Any",
  initialDuration = "Monthly Stay",
  onSearch,
}: {
  initialCity?: string;
  initialType?: AccommodationType | "Any";
  initialDuration?: StayDuration;
  onSearch: (city: string, type: AccommodationType | "Any", duration: StayDuration) => void;
}) {
  const citiesQuery = useQuery({
    queryKey: ["hostel-cities"],
    queryFn: getHostelCities,
    staleTime: 60_000,
  });

  const cities = citiesQuery.data?.cities ?? [];
  const cityOptions =
    initialCity && !cities.includes(initialCity) ? [initialCity, ...cities] : cities;

  return (
    <form
      className="grid gap-3 rounded-lg border border-border bg-card p-3 shadow-soft sm:grid-cols-2 sm:items-end sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const city = String(data.get("city") ?? "");
        const value = String(data.get("type") ?? "Any");
        const rawDuration = String(data.get("duration") ?? "Monthly Stay");
        const duration: StayDuration =
          rawDuration === "Short Stay" ? "Short Stay" : "Monthly Stay";
        onSearch(city, value === "Any" ? "Any" : (value as AccommodationType), duration);
      }}
    >
      <label className="grid min-w-0 gap-1.5">
        <span className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
          <MapPin className="size-4 text-brand-gold" /> City
        </span>
        <select
          className="form-control"
          name="city"
          defaultValue={initialCity}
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
          <Users className="size-4 text-brand-gold" /> Accommodation
        </span>
        <select
          className="form-control"
          name="type"
          defaultValue={initialType}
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
          defaultValue={initialDuration}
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
