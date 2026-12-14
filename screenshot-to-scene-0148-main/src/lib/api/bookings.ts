import { apiRequest } from "@/lib/api/client";
import type { BookingDto, PaginatedResponse, StayDuration } from "@/lib/api/types";

export async function createBookingEnquiry(payload: {
  hostel_id: string;
  room_sharing?: number | null;
  room_type?: string;
  stay_duration?: StayDuration;
  check_in_date?: string;
  check_out_date?: string;
  notes?: string;
}): Promise<BookingDto> {
  return await apiRequest<BookingDto>("/api/v1/bookings/", {
    method: "POST",
    body: payload,
  });
}

export async function createVisitorBookingEnquiry(payload: {
  guest_name: string;
  guest_phone: string;
  guest_email: string;
  hostel_id: string;
  room_sharing?: number | null;
  room_type?: string;
  stay_duration?: StayDuration;
  check_in_date?: string;
  check_out_date?: string;
  notes?: string;
}): Promise<BookingDto> {
  return await apiRequest<BookingDto>("/api/v1/bookings/visitor/", {
    method: "POST",
    body: payload,
    auth: false,
  });
}

export async function listMyBookings(page = 1): Promise<PaginatedResponse<BookingDto>> {
  return await apiRequest<PaginatedResponse<BookingDto>>(`/api/v1/bookings/my/?page=${page}`);
}

export async function getMyBooking(id: string): Promise<BookingDto> {
  return await apiRequest<BookingDto>(`/api/v1/bookings/my/${encodeURIComponent(id)}/`);
}
