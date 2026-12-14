export type AccommodationType = "Boys" | "Girls" | "Co-Living";
export type StayDuration = "Monthly Stay" | "Short Stay";
export type UserRole = "resident" | "owner" | "admin";
export type VerificationStatus = "pending" | "approved" | "rejected" | "suspended";
export type BookingStatus = "pending" | "confirmed" | "cancelled";
export type PhotoCategory =
  | "Hostel Building"
  | "Rooms"
  | "Hall / Common Area"
  | "Balcony"
  | "Dining Area"
  | "CCTV Security"
  | "Washrooms"
  | "Terrace / Other Areas";

export type Property = {
  id: string;
  slug: string;
  name: string;
  city: string;
  locality: string;
  accommodation: AccommodationType;
  rating: number;
  reviews: number;
  monthlyRent: number;
  dailyRent?: number | null;
  rooms: number;
  floors: number;
  beds: number;
  availableBeds: number;
  lift: boolean;
  image: string;
  description: string;
  facilities: string[];
  supportsMonthlyStay?: boolean;
  supportsShortStay?: boolean;
};

export type FacilityDto = {
  id: string;
  slug: string;
  title: string;
  description: string;
  icon: string;
  display_order: number;
};

export type HostelSummaryDto = {
  id: string;
  slug: string;
  name: string;
  city: string;
  locality: string;
  accommodation_type: AccommodationType;
  rating: number;
  review_count: number;
  monthly_rent: string;
  daily_rent?: string | null;
  rooms_count: number;
  floors_count: number;
  total_beds: number;
  available_beds: number;
  has_lift: boolean;
  cover_image: string;
  description: string;
  facilities: string[];
  supports_monthly_stay?: boolean;
  supports_short_stay?: boolean;
};

export type HostelDetailDto = HostelSummaryDto & {
  address: string;
  state: string;
  district: string;
  pincode: string;
  contact_phone: string;
  contact_email: string;
  verification_status: VerificationStatus;
  food_note: string;
  meal_timings: { morning: string; afternoon: string; night: string };
  facility_items: FacilityDto[];
};

export type PaginatedResponse<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

export type UserDto = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  is_email_verified: boolean;
  notifications_enabled: boolean;
  has_hostel: boolean;
  created_at: string;
};

export type RoomListingSummaryDto = {
  id: string;
  title: string;
  sharing: number;
  rent: string;
  max_rent: string;
  price_unit?: "month" | "day";
  stay_duration?: StayDuration;
  available: number;
  room_count: number;
  features: string[];
};

export type RoomDto = {
  id: string;
  floor_id: string;
  floor_number: number;
  room_number: string;
  sharing: number;
  total_beds: number;
  filled_beds: number;
  available_beds: number;
  monthly_rent: string;
  daily_rent?: string | null;
  supports_monthly_stay?: boolean;
  supports_short_stay?: boolean;
  features: string[];
  image: string;
  created_at: string;
  updated_at: string;
};

export type OwnerRoom = {
  id: string;
  floorId: string;
  floor: number;
  number: string;
  sharing: number;
  totalBeds: number;
  filledBeds: number;
  availableBeds: number;
  monthlyRent: number;
  features: string[];
};

export type FloorDto = {
  id: string;
  number: number;
  label: string;
  room_count: number;
};

export type FoodMenuDayDto = {
  day_of_week: number;
  day: string;
  morning: string;
  afternoon: string;
  night: string;
  updated_at?: string;
};

export type FoodMenuResponseDto = {
  food_note: string;
  meal_timings: { morning: string; afternoon: string; night: string };
  menu: FoodMenuDayDto[];
};

export type HostelPhotoDto = {
  id: string;
  category: PhotoCategory;
  title: string;
  image: string;
  created_at: string;
};

export type ReviewDto = {
  id: string;
  resident_name: string;
  rating: number;
  comment: string;
  owner_reply: string;
  owner_replied_at: string | null;
  status: string;
  created_at: string;
};

export type BookingDto = {
  id: string;
  reference: string;
  guest_name: string;
  hostel_id: string;
  hostel_name: string;
  hostel_city: string;
  room_sharing: number | null;
  room_type: string;
  stay_duration?: StayDuration;
  check_in_date?: string | null;
  check_out_date?: string | null;
  billable_days?: number | null;
  daily_rate?: string | null;
  monthly_rate?: string | null;
  estimated_total?: string | null;
  notes: string;
  status: BookingStatus;
  status_updated_at: string | null;
  created_at: string;
  updated_at: string;
};

export type WeeklyUpdateDto = {
  id: string;
  message: string;
  author_name?: string;
  created_at: string;
};

export type OwnerHostelProfileDto = {
  id: string;
  slug: string;
  name: string;
  owner_contact_name: string;
  contact_phone: string;
  contact_email: string;
  address: string;
  description: string;
  city: string;
  locality: string;
  state: string;
  district: string;
  pincode: string;
  accommodation_type: AccommodationType;
  starting_monthly_rent: string;
  effective_monthly_rent: string;
  supports_monthly_stay?: boolean;
  supports_short_stay?: boolean;
  has_lift: boolean;
  cover_image: string;
  verification_status: VerificationStatus;
  is_active: boolean;
  verified_at: string | null;
  rejection_reason: string;
  floors_count: number;
  rooms_count: number;
  total_beds: number;
  updated_at: string;
  reverification_triggered?: boolean;
};

export type HostelApplicationDto = {
  id: string;
  owner_name: string;
  contact_phone: string;
  hostel_name: string;
  city: string;
  locality: string;
  accommodation_type: AccommodationType;
  starting_monthly_rent: string;
  address: string;
  status: VerificationStatus;
  admin_notes: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
};

export type OwnerDashboardDto = {
  hostel: OwnerHostelProfileDto;
  stats: {
    total_rooms: number;
    total_floors: number;
    total_beds: number;
    filled_beds: number;
    available_beds: number;
    occupancy_percentage: number;
    pending_bookings_count: number;
  };
  room_summaries: RoomDto[];
  todays_menu: FoodMenuDayDto | null;
  recent_updates: WeeklyUpdateDto[];
  recent_bookings: {
    id: string;
    reference: string;
    guest_name: string;
    hostel_name: string;
    room_type: string;
    stay_duration?: StayDuration;
    check_in_date?: string | null;
    check_out_date?: string | null;
    billable_days?: number | null;
    daily_rate?: string | null;
    monthly_rate?: string | null;
    estimated_total?: string | null;
    status: BookingStatus;
    created_at: string;
  }[];
};

export type OwnerReportsDto = {
  total_rooms: number;
  total_floors: number;
  total_beds: number;
  filled_beds: number;
  available_beds: number;
  occupancy_percentage: number;
  total_bookings: number;
  floor_breakdown: {
    floor_id: string;
    floor_number: number;
    label: string;
    rooms_count: number;
    total_beds: number;
    filled_beds: number;
    available_beds: number;
    occupancy_percentage: number;
  }[];
  room_breakdown: RoomDto[];
};

export type OwnerSettingsDto = {
  notifications_enabled: boolean;
  hostel_id: string | null;
  hostel_name: string | null;
  hostel_address: string | null;
  verification_status: VerificationStatus | null;
};

export type OwnerPreviewDto = {
  is_owner_preview: boolean;
  hostel: HostelDetailDto;
  room_listings: RoomListingSummaryDto[];
  short_stay_room_listings?: RoomListingSummaryDto[];
  rooms: RoomDto[];
  food_menu: FoodMenuDayDto[];
  photos: HostelPhotoDto[];
};

export function mapHostelSummaryToProperty(dto: HostelSummaryDto): Property {
  return {
    id: dto.id,
    slug: dto.slug,
    name: dto.name,
    city: dto.city,
    locality: dto.locality,
    accommodation: dto.accommodation_type,
    rating: Number(dto.rating || 0),
    reviews: Number(dto.review_count || 0),
    monthlyRent: Math.round(Number(dto.monthly_rent || 0)),
    dailyRent: dto.daily_rent != null ? Math.round(Number(dto.daily_rent)) : null,
    rooms: Number(dto.rooms_count || 0),
    floors: Number(dto.floors_count || 0),
    beds: Number(dto.total_beds || 0),
    availableBeds: Number(dto.available_beds || 0),
    lift: Boolean(dto.has_lift),
    image: dto.cover_image || "/images/sri-sadan-building.png",
    description: dto.description,
    facilities: dto.facilities ?? [],
    supportsMonthlyStay: dto.supports_monthly_stay ?? true,
    supportsShortStay: dto.supports_short_stay ?? false,
  };
}

export function mapRoomDtoToOwnerRoom(dto: RoomDto): OwnerRoom {
  return {
    id: dto.id,
    floorId: dto.floor_id,
    floor: dto.floor_number,
    number: dto.room_number,
    sharing: dto.sharing,
    totalBeds: dto.total_beds,
    filledBeds: dto.filled_beds,
    availableBeds: dto.available_beds,
    monthlyRent: Math.round(Number(dto.monthly_rent || 0)),
    features: dto.features ?? [],
  };
}
