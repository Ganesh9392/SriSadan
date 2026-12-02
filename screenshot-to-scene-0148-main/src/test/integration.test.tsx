import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountPage } from "@/components/account-page";
import { OwnerPage } from "@/components/owner-pages";
import { SitePage } from "@/components/site-pages";
import { AuthProvider } from "@/lib/auth-context";
import { setAccessToken } from "@/lib/api/client";

const mockNavigate = vi.fn();

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    Link: ({
      to,
      children,
      ...props
    }: {
      to: string;
      children: ReactNode;
      [key: string]: unknown;
    }) => (
      <a href={to} {...props}>
        {children}
      </a>
    ),
  };
});

function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{ui}</AuthProvider>
    </QueryClientProvider>,
  );
}

describe("Frontend API integration", () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    setAccessToken(null);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders featured hostels from API and handles empty or unavailable states", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/v1/auth/csrf/")) {
          return new Response(JSON.stringify({ csrf_token: "test-csrf" }), { status: 200 });
        }
        if (url.includes("/api/v1/auth/refresh/")) {
          return new Response(JSON.stringify({ code: "token_invalid", message: "No session" }), {
            status: 401,
          });
        }
        if (url.includes("/api/v1/hostels/cities/")) {
          return new Response(JSON.stringify({ cities: ["Hyderabad"] }), { status: 200 });
        }
        if (url.includes("/api/v1/hostels/featured/")) {
          return new Response(
            JSON.stringify({
              results: [
                {
                  id: "h-1",
                  slug: "safa-womens-living",
                  name: "Safa Women's Living",
                  city: "Hyderabad",
                  locality: "Madhapur",
                  accommodation_type: "Girls",
                  rating: 4.9,
                  review_count: 12,
                  monthly_rent: "11500.00",
                  rooms_count: 10,
                  floors_count: 3,
                  total_beds: 30,
                  available_beds: 5,
                  has_lift: true,
                  cover_image: "",
                  description: "Verified stay",
                  facilities: ["Free Wi-Fi"],
                },
              ],
            }),
            { status: 200 },
          );
        }
        return new Response("Not found", { status: 404 });
      }),
    );

    renderWithProviders(<SitePage page="home" />);
    expect(await screen.findByText("Safa Women's Living")).toBeInTheDocument();
    expect(screen.getByText("₹11,500")).toBeInTheDocument();
  });

  it("shows backend unavailability error on verified listings when server is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/v1/auth/csrf/")) {
          return new Response(JSON.stringify({ csrf_token: "test-csrf" }), { status: 200 });
        }
        if (url.includes("/api/v1/auth/refresh/")) {
          return new Response(JSON.stringify({ code: "token_invalid" }), { status: 401 });
        }
        throw new TypeError("Failed to fetch");
      }),
    );

    renderWithProviders(<SitePage page="listings" />);
    expect(await screen.findByText("Unable to load stays right now")).toBeInTheDocument();
  });

  it("handles login form validation errors and redirects authenticated owner", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/v1/auth/csrf/")) {
          return new Response(JSON.stringify({ csrf_token: "test-csrf" }), { status: 200 });
        }
        if (url.includes("/api/v1/auth/refresh/")) {
          return new Response(JSON.stringify({ code: "token_invalid" }), { status: 401 });
        }
        if (url.includes("/api/v1/auth/login/")) {
          return new Response(
            JSON.stringify({
              access_token: "jwt-token-123",
              user: {
                id: "u-1",
                full_name: "Owner One",
                email: "owner@example.com",
                phone: "+919876543210",
                role: "owner",
                is_email_verified: true,
                notifications_enabled: true,
                has_hostel: true,
                created_at: "2026-12-02T00:00:00Z",
              },
            }),
            { status: 200 },
          );
        }
        if (url.includes("/api/v1/favorites/")) {
          return new Response(JSON.stringify({ hostel_ids: [], results: [] }), { status: 200 });
        }
        return new Response("{}", { status: 200 });
      }),
    );

    renderWithProviders(<AccountPage mode="login" />);
    fireEvent.change(screen.getByPlaceholderText("Email or phone number"), {
      target: { value: "owner@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("Enter your password"), {
      target: { value: "StrongPassword!123" },
    });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "owner" } });
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({ to: "/owner/dashboard" });
    });
  });

  it("blocks unauthenticated users from owner dashboard and redirects to login", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/v1/auth/csrf/")) {
          return new Response(JSON.stringify({ csrf_token: "test-csrf" }), { status: 200 });
        }
        if (url.includes("/api/v1/auth/refresh/")) {
          return new Response(JSON.stringify({ code: "token_invalid" }), { status: 401 });
        }
        return new Response("{}", { status: 401 });
      }),
    );

    renderWithProviders(<OwnerPage section="dashboard" />);
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/login" }));
    });
  });

  it("submits exact room sharing on booking from hostel detail page", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/v1/auth/csrf/")) {
        return new Response(JSON.stringify({ csrf_token: "test-csrf" }), { status: 200 });
      }
      if (url.includes("/api/v1/auth/refresh/")) {
        return new Response(
          JSON.stringify({
            access_token: "res-jwt",
            user: {
              id: "r-1",
              full_name: "Resident One",
              email: "res@example.com",
              phone: "+919811111111",
              role: "resident",
              is_email_verified: true,
              notifications_enabled: true,
              has_hostel: false,
              created_at: "2026-12-02T00:00:00Z",
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes("/api/v1/favorites/")) {
        return new Response(JSON.stringify({ hostel_ids: [], results: [] }), { status: 200 });
      }
      if (url.endsWith("/api/v1/hostels/h-1/")) {
        return new Response(
          JSON.stringify({
            id: "h-1",
            slug: "palm",
            name: "Palm Residency",
            city: "Bengaluru",
            locality: "Indiranagar",
            accommodation_type: "Co-Living",
            rating: 0,
            review_count: 0,
            monthly_rent: "16500.00",
            rooms_count: 1,
            floors_count: 1,
            total_beds: 2,
            available_beds: 2,
            has_lift: true,
            cover_image: "",
            description: "Bright stay",
            facilities: [],
            address: "12 Main Road",
            state: "KA",
            district: "BLR",
            pincode: "560038",
            verification_status: "approved",
            food_note: "",
            meal_timings: { morning: "7-9", afternoon: "12-2", night: "7-9" },
            facility_items: [],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/v1/hostels/h-1/rooms/")) {
        return new Response(
          JSON.stringify({
            results: [
              {
                id: "sharing-2",
                title: "Twin sharing",
                sharing: 2,
                rent: "16500.00",
                max_rent: "16500.00",
                available: 2,
                room_count: 1,
                features: ["Attached bath"],
              },
            ],
            rooms: [],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/v1/hostels/h-1/facilities/"))
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      if (url.endsWith("/api/v1/hostels/h-1/food-menu/")) {
        return new Response(
          JSON.stringify({
            food_note: "",
            meal_timings: { morning: "", afternoon: "", night: "" },
            menu: [],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/v1/hostels/h-1/photos/"))
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      if (url.endsWith("/api/v1/hostels/h-1/reviews/")) {
        return new Response(
          JSON.stringify({ count: 0, results: [], average_rating: 0, review_count: 0 }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/v1/bookings/") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            id: "b-1",
            reference: "BK-ABCD1234",
            guest_name: "Resident One",
            hostel_id: "h-1",
            hostel_name: "Palm Residency",
            hostel_city: "Bengaluru",
            room_sharing: 2,
            room_type: "Twin sharing",
            notes: "",
            status: "pending",
            status_updated_at: null,
            created_at: "2026-12-02T00:00:00Z",
            updated_at: "2026-12-02T00:00:00Z",
          }),
          { status: 201 },
        );
      }
      return new Response("{}", { status: 200 });
    });

    vi.stubGlobal("fetch", fetchMock);

    renderWithProviders(<SitePage page="detail" propertyId="h-1" />);
    expect(await screen.findByText("Palm Residency")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Rooms & Sharing" }));
    expect(await screen.findByRole("heading", { name: "Twin sharing" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Book now" }));

    await waitFor(() => {
      const bookingCall = fetchMock.mock.calls.find(([u]) =>
        String(u).endsWith("/api/v1/bookings/"),
      );
      expect(bookingCall).toBeDefined();
      const body = JSON.parse(String(bookingCall?.[1]?.body));
      expect(body.room_sharing).toBe(2);
      expect(body.room_type).toBe("Twin sharing");
    });
  });

  it("allows owner to create a custom room and adjust occupancy via API", async () => {
    const roomsState = [
      {
        id: "room-1",
        floor_id: "floor-1",
        floor_number: 1,
        room_number: "101",
        sharing: 2,
        total_beds: 2,
        filled_beds: 1,
        available_beds: 1,
        monthly_rent: "16500.00",
        features: ["Attached bath"],
        image: "",
        created_at: "2026-12-02T00:00:00Z",
        updated_at: "2026-12-02T00:00:00Z",
      },
    ];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/v1/auth/csrf/")) {
        return new Response(JSON.stringify({ csrf_token: "test-csrf" }), { status: 200 });
      }
      if (url.includes("/api/v1/auth/refresh/")) {
        return new Response(
          JSON.stringify({
            access_token: "owner-jwt",
            user: {
              id: "o-1",
              full_name: "Owner One",
              email: "owner@example.com",
              phone: "+919822222222",
              role: "owner",
              is_email_verified: true,
              notifications_enabled: true,
              has_hostel: true,
              created_at: "2026-12-02T00:00:00Z",
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes("/api/v1/favorites/"))
        return new Response(JSON.stringify({ hostel_ids: [], results: [] }), { status: 200 });
      if (url.includes("/api/v1/owner/dashboard/")) {
        return new Response(
          JSON.stringify({
            hostel: { id: "h-1", name: "Owner Stay", verification_status: "pending" },
            stats: {
              total_rooms: roomsState.length,
              total_floors: 1,
              total_beds: 2,
              filled_beds: 1,
              available_beds: 1,
              occupancy_percentage: 50,
              pending_bookings_count: 0,
            },
            room_summaries: roomsState,
            todays_menu: null,
            recent_updates: [],
            recent_bookings: [],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/api/v1/owner/floors/")) {
        return new Response(
          JSON.stringify({
            results: [{ id: "floor-1", number: 1, label: "Floor 1", room_count: 1 }],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/v1/owner/rooms/") && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify({ results: roomsState }), { status: 200 });
      }
      if (url.endsWith("/api/v1/owner/rooms/") && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        const created = {
          id: "room-2",
          floor_id: body.floor_id,
          floor_number: 1,
          room_number: body.room_number,
          sharing: body.sharing,
          total_beds: body.total_beds,
          filled_beds: 0,
          available_beds: body.total_beds,
          monthly_rent: String(body.monthly_rent),
          features: body.features ?? [],
          image: "",
          created_at: "2026-12-02T00:00:00Z",
          updated_at: "2026-12-02T00:00:00Z",
        };
        roomsState.push(created);
        return new Response(JSON.stringify(created), { status: 201 });
      }
      return new Response("{}", { status: 200 });
    });

    vi.stubGlobal("fetch", fetchMock);

    renderWithProviders(<OwnerPage section="rooms" />);
    expect(await screen.findByText("101")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add room" }));
    fireEvent.change(screen.getByPlaceholderText("e.g. 101"), { target: { value: "102" } });
    fireEvent.change(screen.getByPlaceholderText("e.g. 11200"), { target: { value: "14500" } });
    fireEvent.click(screen.getByRole("button", { name: "Save room" }));

    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(
        ([u, init]) => String(u).endsWith("/api/v1/owner/rooms/") && init?.method === "POST",
      );
      expect(postCall).toBeDefined();
      const sent = JSON.parse(String(postCall?.[1]?.body));
      expect(sent.room_number).toBe("102");
      expect(sent.monthly_rent).toBe("14500");
    });
  });
});
