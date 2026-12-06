import type { AccommodationType, PhotoCategory, Property, StayDuration } from "@/lib/api/types";

export type { AccommodationType, PhotoCategory, Property, StayDuration };

export type RoomListing = {
  id: string;
  title: string;
  sharing: number;
  rent: number;
  maxRent?: number;
  image: string;
  available: number;
  features: string[];
};

export const ACCOMMODATION_TYPES: AccommodationType[] = ["Boys", "Girls", "Co-Living"];
export const STAY_DURATIONS: StayDuration[] = ["Monthly Stay", "Short Stay"];

export const GALLERY_CATEGORIES: ("All" | PhotoCategory)[] = [
  "All",
  "Hostel Building",
  "Rooms",
  "Hall / Common Area",
  "Balcony",
  "Dining Area",
  "CCTV Security",
  "Washrooms",
  "Terrace / Other Areas",
];

const LEGACY_CATEGORY_MAP: Record<string, PhotoCategory> = {
  Hall: "Hall / Common Area",
  Others: "Terrace / Other Areas",
};

const VALID_PHOTO_CATEGORIES = new Set<string>(
  GALLERY_CATEGORIES.filter((c): c is PhotoCategory => c !== "All"),
);

export function normalizePhotoCategory(category: string): PhotoCategory {
  const mapped = LEGACY_CATEGORY_MAP[category];
  if (mapped) {
    return mapped;
  }
  if (VALID_PHOTO_CATEGORIES.has(category)) {
    return category as PhotoCategory;
  }
  return "Terrace / Other Areas";
}

export function normalizeFacilityTitle(title: string): string {
  return title === "Delicious Food" ? "Food / Dining" : title;
}

export const FACILITY_ITEMS = [
  {
    title: "Free Wi-Fi",
    description: "Stay connected in your room and shared spaces.",
    icon: "wifi",
  },
  {
    title: "Comfortable Rooms",
    description: "Bright rooms with restful beds and thoughtful storage.",
    icon: "bed",
  },
  {
    title: "Attached Bathroom",
    description: "Private, well-maintained washrooms in select rooms.",
    icon: "bath",
  },
  {
    title: "Food / Dining",
    description: "Fresh, homestyle meals prepared every day.",
    icon: "food",
  },
  {
    title: "Washing Machines",
    description: "Convenient laundry facilities for residents.",
    icon: "laundry",
  },
  {
    title: "CCTV Security",
    description: "Monitored common areas and secure entry points.",
    icon: "camera",
  },
  {
    title: "Power Backup",
    description: "Backup power helps keep daily routines on track.",
    icon: "power",
  },
  {
    title: "RO Water",
    description: "Filtered drinking water available on every floor.",
    icon: "water",
  },
  { title: "Common TV Hall", description: "Relax and connect in the shared lounge.", icon: "tv" },
] as const;

export function filterProperties(
  properties: Property[],
  city: string,
  accommodation: AccommodationType | "Any",
  stayDuration?: StayDuration,
) {
  const cityQuery = city.trim().toLocaleLowerCase();
  return properties.filter((property) => {
    const matchesCity = !cityQuery || property.city.toLocaleLowerCase().includes(cityQuery);
    const matchesType = accommodation === "Any" || property.accommodation === accommodation;
    const matchesDuration =
      !stayDuration ||
      (stayDuration === "Monthly Stay"
        ? property.supportsMonthlyStay !== false
        : Boolean(property.supportsShortStay));
    return matchesCity && matchesType && matchesDuration;
  });
}

export function formatINR(amount: number | string) {
  const numeric = typeof amount === "string" ? Number(amount) : amount;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(numeric) ? numeric : 0);
}

export function adjustOccupiedBeds(occupied: number, capacity: number, change: number) {
  return Math.min(Math.max(occupied + change, 0), capacity);
}

export function formatDisplayDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
