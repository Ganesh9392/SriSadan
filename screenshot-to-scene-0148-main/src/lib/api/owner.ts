import { apiDownloadBlob, apiRequest } from "@/lib/api/client";
import type {
  AccommodationType,
  BookingDto,
  FacilityDto,
  FloorDto,
  FoodMenuDayDto,
  FoodMenuResponseDto,
  HostelPhotoDto,
  OwnerDashboardDto,
  OwnerHostelProfileDto,
  OwnerPreviewDto,
  OwnerReportsDto,
  OwnerSettingsDto,
  PaginatedResponse,
  PhotoCategory,
  ReviewDto,
  RoomDto,
  WeeklyUpdateDto,
} from "@/lib/api/types";

export async function getOwnerDashboard(): Promise<OwnerDashboardDto> {
  return await apiRequest<OwnerDashboardDto>("/api/v1/owner/dashboard/");
}

export async function getOwnerProfile(): Promise<OwnerHostelProfileDto> {
  return await apiRequest<OwnerHostelProfileDto>("/api/v1/owner/profile/");
}

export async function updateOwnerProfile(
  payload: Partial<{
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
    supports_monthly_stay: boolean;
    supports_short_stay: boolean;
    has_lift: boolean;
  }>,
): Promise<OwnerHostelProfileDto> {
  return await apiRequest<OwnerHostelProfileDto>("/api/v1/owner/profile/", {
    method: "PATCH",
    body: payload,
  });
}

export async function uploadOwnerCoverImage(file: File): Promise<OwnerHostelProfileDto> {
  const formData = new FormData();
  formData.append("cover_image", file);
  return await apiRequest<OwnerHostelProfileDto>("/api/v1/owner/profile/cover-image/", {
    method: "POST",
    body: formData,
  });
}

export async function listOwnerFloors(): Promise<{ results: FloorDto[] }> {
  return await apiRequest<{ results: FloorDto[] }>("/api/v1/owner/floors/");
}

export async function createOwnerFloor(payload: {
  number: number;
  label?: string;
}): Promise<FloorDto> {
  return await apiRequest<FloorDto>("/api/v1/owner/floors/", {
    method: "POST",
    body: payload,
  });
}

export async function deleteOwnerFloor(id: string): Promise<void> {
  await apiRequest<void>(`/api/v1/owner/floors/${encodeURIComponent(id)}/`, {
    method: "DELETE",
  });
}

export async function listOwnerRooms(floorId?: string): Promise<{ results: RoomDto[] }> {
  const qs = floorId ? `?floor_id=${encodeURIComponent(floorId)}` : "";
  return await apiRequest<{ results: RoomDto[] }>(`/api/v1/owner/rooms/${qs}`);
}

export async function createOwnerRoom(payload: {
  floor_id: string;
  room_number: string;
  sharing: number;
  total_beds: number;
  filled_beds?: number;
  monthly_rent: string;
  daily_rent?: string | null;
  supports_monthly_stay?: boolean;
  supports_short_stay?: boolean;
  features?: string[];
}): Promise<RoomDto> {
  return await apiRequest<RoomDto>("/api/v1/owner/rooms/", {
    method: "POST",
    body: payload,
  });
}

export async function updateOwnerRoom(
  id: string,
  payload: Partial<{
    floor_id: string;
    room_number: string;
    sharing: number;
    total_beds: number;
    monthly_rent: string;
    daily_rent: string | null;
    supports_monthly_stay: boolean;
    supports_short_stay: boolean;
    features: string[];
  }>,
): Promise<RoomDto> {
  return await apiRequest<RoomDto>(`/api/v1/owner/rooms/${encodeURIComponent(id)}/`, {
    method: "PATCH",
    body: payload,
  });
}

export async function deleteOwnerRoom(id: string): Promise<void> {
  await apiRequest<void>(`/api/v1/owner/rooms/${encodeURIComponent(id)}/`, {
    method: "DELETE",
  });
}

export async function updateOwnerRoomOccupancy(id: string, delta: number): Promise<RoomDto> {
  return await apiRequest<RoomDto>(`/api/v1/owner/rooms/${encodeURIComponent(id)}/occupancy/`, {
    method: "PATCH",
    body: { delta },
  });
}

export async function getOwnerFacilities(): Promise<{
  selected_ids: string[];
  facilities: FacilityDto[];
  catalog: FacilityDto[];
}> {
  return await apiRequest<{
    selected_ids: string[];
    facilities: FacilityDto[];
    catalog: FacilityDto[];
  }>("/api/v1/owner/facilities/");
}

export async function updateOwnerFacilities(facilityIds: string[]): Promise<{
  selected_ids: string[];
  facilities: FacilityDto[];
}> {
  return await apiRequest<{ selected_ids: string[]; facilities: FacilityDto[] }>(
    "/api/v1/owner/facilities/",
    {
      method: "PUT",
      body: { facility_ids: facilityIds },
    },
  );
}

export async function getOwnerFoodMenu(): Promise<FoodMenuResponseDto> {
  return await apiRequest<FoodMenuResponseDto>("/api/v1/owner/food-menu/");
}

export async function updateOwnerFoodMenu(payload: {
  food_note: string;
  meal_timings: { morning: string; afternoon: string; night: string };
  menu: Pick<FoodMenuDayDto, "day_of_week" | "morning" | "afternoon" | "night">[];
}): Promise<FoodMenuResponseDto> {
  return await apiRequest<FoodMenuResponseDto>("/api/v1/owner/food-menu/", {
    method: "PUT",
    body: payload,
  });
}

export async function listOwnerPhotos(): Promise<{ results: HostelPhotoDto[] }> {
  return await apiRequest<{ results: HostelPhotoDto[] }>("/api/v1/owner/photos/");
}

export async function uploadOwnerPhoto(payload: {
  title: string;
  category: PhotoCategory;
  image: File;
}): Promise<HostelPhotoDto> {
  const formData = new FormData();
  formData.append("title", payload.title);
  formData.append("category", payload.category);
  formData.append("image", payload.image);
  return await apiRequest<HostelPhotoDto>("/api/v1/owner/photos/", {
    method: "POST",
    body: formData,
  });
}

export async function deleteOwnerPhoto(id: string): Promise<void> {
  await apiRequest<void>(`/api/v1/owner/photos/${encodeURIComponent(id)}/`, {
    method: "DELETE",
  });
}

export async function listOwnerBookings(
  statusFilter?: string,
  page = 1,
): Promise<PaginatedResponse<BookingDto> & { pending_count: number }> {
  const params = new URLSearchParams({ page: String(page) });
  if (statusFilter) params.set("status", statusFilter);
  return await apiRequest<PaginatedResponse<BookingDto> & { pending_count: number }>(
    `/api/v1/owner/bookings/?${params.toString()}`,
  );
}

export async function updateOwnerBookingStatus(
  id: string,
  status: "confirmed" | "cancelled",
): Promise<BookingDto> {
  return await apiRequest<BookingDto>(`/api/v1/owner/bookings/${encodeURIComponent(id)}/status/`, {
    method: "PATCH",
    body: { status },
  });
}

export async function listOwnerReviews(page = 1): Promise<PaginatedResponse<ReviewDto>> {
  return await apiRequest<PaginatedResponse<ReviewDto>>(`/api/v1/owner/reviews/?page=${page}`);
}

export async function replyToOwnerReview(id: string, owner_reply: string): Promise<ReviewDto> {
  return await apiRequest<ReviewDto>(`/api/v1/owner/reviews/${encodeURIComponent(id)}/reply/`, {
    method: "PATCH",
    body: { owner_reply },
  });
}

export async function listOwnerUpdates(): Promise<{ results: WeeklyUpdateDto[] }> {
  return await apiRequest<{ results: WeeklyUpdateDto[] }>("/api/v1/owner/updates/");
}

export async function createOwnerUpdate(message: string): Promise<WeeklyUpdateDto> {
  return await apiRequest<WeeklyUpdateDto>("/api/v1/owner/updates/", {
    method: "POST",
    body: { message },
  });
}

export async function getOwnerReports(): Promise<OwnerReportsDto> {
  return await apiRequest<OwnerReportsDto>("/api/v1/owner/reports/");
}

export async function downloadOwnerReportCsv(): Promise<Blob> {
  return await apiDownloadBlob("/api/v1/owner/reports/export/");
}

export async function getOwnerSettings(): Promise<OwnerSettingsDto> {
  return await apiRequest<OwnerSettingsDto>("/api/v1/owner/settings/");
}

export async function updateOwnerSettings(
  notifications_enabled: boolean,
): Promise<OwnerSettingsDto> {
  return await apiRequest<OwnerSettingsDto>("/api/v1/owner/settings/", {
    method: "PATCH",
    body: { notifications_enabled },
  });
}

export async function getOwnerPreview(): Promise<OwnerPreviewDto> {
  return await apiRequest<OwnerPreviewDto>("/api/v1/owner/preview/");
}
