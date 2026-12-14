import { apiRequest } from "@/lib/api/client";
import type {
  AccommodationType,
  FacilityDto,
  FoodMenuResponseDto,
  HostelDetailDto,
  HostelPhotoDto,
  HostelSummaryDto,
  OwnerHostelProfileDto,
  PaginatedResponse,
  ReviewDto,
  RoomDto,
  RoomListingSummaryDto,
  StayDuration,
} from "@/lib/api/types";

export type HostelListQuery = {
  city?: string;
  locality?: string;
  accommodation?: AccommodationType | "Any";
  stayDuration?: StayDuration;
  ordering?: "rating" | "-rating" | "monthly_rent" | "-monthly_rent";
  minMonthlyRent?: number;
  maxMonthlyRent?: number;
  minDailyRent?: number;
  maxDailyRent?: number;
  page?: number;
  pageSize?: number;
};

export async function listHostels(
  query: HostelListQuery = {},
): Promise<PaginatedResponse<HostelSummaryDto>> {
  const params = new URLSearchParams();
  if (query.city && query.city.trim()) params.set("city", query.city.trim());
  if (query.locality && query.locality.trim()) params.set("locality", query.locality.trim());
  if (query.accommodation && query.accommodation !== "Any")
    params.set("accommodation", query.accommodation);
  if (query.stayDuration) params.set("stay_duration", query.stayDuration);
  if (query.ordering) params.set("ordering", query.ordering);
  if (query.minMonthlyRent != null) params.set("min_monthly_rent", String(query.minMonthlyRent));
  if (query.maxMonthlyRent != null) params.set("max_monthly_rent", String(query.maxMonthlyRent));
  if (query.minDailyRent != null) params.set("min_daily_rent", String(query.minDailyRent));
  if (query.maxDailyRent != null) params.set("max_daily_rent", String(query.maxDailyRent));
  if (query.page) params.set("page", String(query.page));
  if (query.pageSize) params.set("page_size", String(query.pageSize));
  const qs = params.toString();
  return await apiRequest<PaginatedResponse<HostelSummaryDto>>(
    `/api/v1/hostels/${qs ? `?${qs}` : ""}`,
    { auth: false },
  );
}

export async function getFeaturedHostels(): Promise<{ results: HostelSummaryDto[] }> {
  return await apiRequest<{ results: HostelSummaryDto[] }>("/api/v1/hostels/featured/", {
    auth: false,
  });
}

export async function getHostelCities(
  scope: "public" | "owner" = "public",
): Promise<{ cities: string[] }> {
  const qs = scope === "owner" ? "?scope=owner" : "";
  return await apiRequest<{ cities: string[] }>(`/api/v1/hostels/cities/${qs}`, { auth: false });
}

export async function getHostelAreas(
  city: string,
  scope: "public" | "owner" = "public",
): Promise<{ city: string; areas: string[] }> {
  const params = new URLSearchParams();
  if (city.trim()) params.set("city", city.trim());
  if (scope === "owner") params.set("scope", "owner");
  const qs = params.toString();
  return await apiRequest<{ city: string; areas: string[] }>(
    `/api/v1/hostels/areas/${qs ? `?${qs}` : ""}`,
    { auth: false },
  );
}

export async function getFacilitiesCatalog(): Promise<{ results: FacilityDto[] }> {
  return await apiRequest<{ results: FacilityDto[] }>("/api/v1/hostels/facilities-catalog/", {
    auth: false,
  });
}

export async function getHostelDetail(id: string): Promise<HostelDetailDto> {
  return await apiRequest<HostelDetailDto>(`/api/v1/hostels/${encodeURIComponent(id)}/`, {
    auth: false,
  });
}

export async function getHostelRooms(
  id: string,
  sharing?: number,
  stayDuration?: StayDuration,
): Promise<{
  results: RoomListingSummaryDto[];
  monthly_results?: RoomListingSummaryDto[];
  short_stay_results?: RoomListingSummaryDto[];
  rooms: RoomDto[];
}> {
  const params = new URLSearchParams();
  if (sharing) params.set("sharing", String(sharing));
  if (stayDuration) params.set("stay_duration", stayDuration);
  const qs = params.toString() ? `?${params.toString()}` : "";
  return await apiRequest<{
    results: RoomListingSummaryDto[];
    monthly_results?: RoomListingSummaryDto[];
    short_stay_results?: RoomListingSummaryDto[];
    rooms: RoomDto[];
  }>(`/api/v1/hostels/${encodeURIComponent(id)}/rooms/${qs}`, {
    auth: false,
  });
}

export async function getHostelFacilities(id: string): Promise<{ results: FacilityDto[] }> {
  return await apiRequest<{ results: FacilityDto[] }>(
    `/api/v1/hostels/${encodeURIComponent(id)}/facilities/`,
    { auth: false },
  );
}

export async function getHostelFoodMenu(id: string): Promise<FoodMenuResponseDto> {
  return await apiRequest<FoodMenuResponseDto>(
    `/api/v1/hostels/${encodeURIComponent(id)}/food-menu/`,
    { auth: false },
  );
}

export async function getHostelPhotos(
  id: string,
  category?: string,
): Promise<{ results: HostelPhotoDto[] }> {
  const qs = category && category !== "All" ? `?category=${encodeURIComponent(category)}` : "";
  return await apiRequest<{ results: HostelPhotoDto[] }>(
    `/api/v1/hostels/${encodeURIComponent(id)}/photos/${qs}`,
    {
      auth: false,
    },
  );
}

export async function getHostelReviews(
  id: string,
): Promise<PaginatedResponse<ReviewDto> & { average_rating: number; review_count: number }> {
  return await apiRequest<
    PaginatedResponse<ReviewDto> & { average_rating: number; review_count: number }
  >(`/api/v1/hostels/${encodeURIComponent(id)}/reviews/`, { auth: false });
}

export async function postHostelReview(
  id: string,
  payload: { rating: number; comment: string },
): Promise<ReviewDto> {
  return await apiRequest<ReviewDto>(`/api/v1/hostels/${encodeURIComponent(id)}/reviews/`, {
    method: "POST",
    body: payload,
  });
}

export async function applyHostelListing(payload: {
  owner_contact_name: string;
  contact_phone: string;
  name: string;
  city: string;
  locality: string;
  accommodation_type: AccommodationType;
  starting_monthly_rent: string;
  address: string;
}): Promise<OwnerHostelProfileDto> {
  return await apiRequest<OwnerHostelProfileDto>("/api/v1/hostels/apply/", {
    method: "POST",
    body: payload,
  });
}

export async function applyHostelApplication(payload: {
  owner_contact_name: string;
  contact_phone: string;
  name: string;
  city: string;
  locality: string;
  accommodation_type: AccommodationType;
  starting_monthly_rent: string;
  address: string;
}): Promise<HostelApplicationDto> {
  return await apiRequest<HostelApplicationDto>("/api/v1/hostels/application/", {
    method: "POST",
    body: payload,
    auth: false,
  });
}

export async function listFavorites(): Promise<{
  hostel_ids: string[];
  results: HostelSummaryDto[];
}> {
  return await apiRequest<{ hostel_ids: string[]; results: HostelSummaryDto[] }>(
    "/api/v1/favorites/",
  );
}

export async function addFavorite(
  hostelId: string,
): Promise<{ hostel_id: string; saved: boolean }> {
  return await apiRequest<{ hostel_id: string; saved: boolean }>("/api/v1/favorites/", {
    method: "POST",
    body: { hostel_id: hostelId },
  });
}

export async function removeFavorite(hostelId: string): Promise<void> {
  await apiRequest<void>(`/api/v1/favorites/${encodeURIComponent(hostelId)}/`, {
    method: "DELETE",
  });
}
