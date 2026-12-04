import {
  Bath,
  BedDouble,
  Cctv,
  Droplets,
  Sparkles,
  Tv,
  Utensils,
  WashingMachine,
  Wifi,
  Zap,
  type LucideIcon,
} from "lucide-react";

export const facilityIconMap: Record<string, LucideIcon> = {
  wifi: Wifi,
  bed: BedDouble,
  bath: Bath,
  food: Utensils,
  laundry: WashingMachine,
  camera: Cctv,
  power: Zap,
  water: Droplets,
  tv: Tv,
};

export function getFacilityIcon(iconKey?: string): LucideIcon {
  if (!iconKey) return Sparkles;
  return facilityIconMap[iconKey] ?? Sparkles;
}
