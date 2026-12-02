import { MapPin, Search, Users } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { getHostelCities } from "@/lib/api/hostels";
import { ACCOMMODATION_TYPES, type AccommodationType } from "@/lib/stays-data";

export function SearchPanel({
  initialCity = "",
  initialType = "Any",
  onSearch,
}: {
  initialCity?: string;
  initialType?: AccommodationType | "Any";
  onSearch: (city: string, type: AccommodationType | "Any") => void;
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
      className="grid gap-3 rounded-lg border border-border bg-card p-3 shadow-soft sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const city = String(data.get("city") ?? "");
        const value = String(data.get("type") ?? "Any");
        onSearch(city, value === "Any" ? "Any" : (value as AccommodationType));
      }}
    >
      <label className="grid gap-1.5">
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
      <label className="grid gap-1.5">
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
      <Button type="submit" className="h-[2.85rem] gap-2 px-6">
        <Search aria-hidden="true" /> Search stays
      </Button>
    </form>
  );
}
