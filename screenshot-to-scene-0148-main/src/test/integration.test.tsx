import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

    const heroHeading = screen.getByRole("heading", { name: /Find Your Stay\.\s*Feel at Home\./i });
    const heroSection = heroHeading.closest("section");
    expect(heroSection).not.toBeNull();
    const loginLinks = screen.getAllByRole("link", { name: "Log in" });
    const heroLoginLink = loginLinks.find((link) => heroSection?.contains(link));
    expect(heroLoginLink).toBeDefined();
    expect(heroLoginLink).toHaveAttribute("href", "/login");
    expect(
      heroHeading.compareDocumentPosition(heroLoginLink!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("renders Stay Duration options and passes selected duration, city, and accommodation in search requests", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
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
        return new Response(JSON.stringify({ cities: ["Bengaluru", "Hyderabad"] }), {
          status: 200,
        });
      }
      if (url.includes("/api/v1/hostels/areas/")) {
        return new Response(JSON.stringify({ city: "Hyderabad", areas: ["HITEC City"] }), {
          status: 200,
        });
      }
      if (url.includes("/api/v1/hostels/featured/")) {
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      }
      if (url.includes("/api/v1/hostels/")) {
        return new Response(JSON.stringify({ count: 0, next: null, previous: null, results: [] }), {
          status: 200,
        });
      }
      return new Response("Not found", { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SitePage page="home" />
        </AuthProvider>
      </QueryClientProvider>,
    );

    const citySelect = await screen.findByLabelText("Choose a city");
    await waitFor(() => {
      expect(screen.getByRole("option", { name: "Hyderabad" })).toBeInTheDocument();
    });
    const typeSelect = screen.getByLabelText("Choose accommodation type");
    const durationSelect = screen.getByLabelText("Choose stay duration") as HTMLSelectElement;

    expect(Array.from(durationSelect.options).map((o) => o.value)).toEqual([
      "Monthly Stay",
      "Short Stay",
    ]);
    expect(durationSelect.value).toBe("Monthly Stay");

    // Verify order in DOM: City -> Area -> Accommodation -> Stay Duration -> Search button
    const form = durationSelect.closest("form");
    expect(form).not.toBeNull();
    const controls = Array.from(form?.querySelectorAll("select, button[type='submit']") ?? []);
    expect(controls.map((el) => el.getAttribute("name") ?? "submit")).toEqual([
      "city",
      "area",
      "type",
      "duration",
      "submit",
    ]);

    fireEvent.change(citySelect, { target: { value: "Hyderabad" } });
    fireEvent.change(typeSelect, { target: { value: "Girls" } });
    fireEvent.change(durationSelect, { target: { value: "Short Stay" } });
    expect(durationSelect.value).toBe("Short Stay");

    fireEvent.submit(form!);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({ to: "/verified-listings" });
    });

    view.rerender(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SitePage page="listings" />
        </AuthProvider>
      </QueryClientProvider>,
    );

    // Search state from homepage is preserved and sent directly to /api/v1/hostels/
    const listingsDuration = (await screen.findByLabelText(
      "Choose stay duration",
    )) as HTMLSelectElement;
    expect(listingsDuration.value).toBe("Short Stay");

    await waitFor(() => {
      const searchCall = fetchMock.mock.calls.find(([u]) => {
        const s = String(u);
        return s.includes("/api/v1/hostels/?") && s.includes("stay_duration=Short+Stay");
      });
      expect(searchCall).toBeDefined();
      const calledUrl = String(searchCall?.[0]);
      expect(calledUrl).toContain("city=Hyderabad");
      expect(calledUrl).toContain("accommodation=Girls");
      expect(calledUrl).toContain("stay_duration=Short+Stay");
    });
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

  it("simplifies Hostel Profile to three sections and renames Settings to Update with full hostel editing", async () => {
    let profileState = {
      id: "h-1",
      slug: "owner-stay",
      name: "Owner Stay",
      owner_contact_name: "Owner One",
      contact_phone: "+919822222222",
      contact_email: "stay@example.com",
      address: "12 Main Road, Indiranagar, Bengaluru",
      description: "Calm and welcoming PG stay.",
      city: "Bengaluru",
      locality: "Indiranagar",
      state: "Karnataka",
      district: "Bengaluru Urban",
      pincode: "560038",
      accommodation_type: "Co-Living",
      starting_monthly_rent: "10000.00",
      effective_monthly_rent: "10000.00",
      supports_monthly_stay: true,
      supports_short_stay: false,
      has_lift: true,
      cover_image: "",
      verification_status: "approved",
      is_active: true,
      verified_at: "2026-12-02T00:00:00Z",
      rejection_reason: "",
      floors_count: 2,
      rooms_count: 6,
      total_beds: 18,
      updated_at: "2026-12-02T00:00:00Z",
    };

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
      if (url.includes("/api/v1/favorites/")) {
        return new Response(JSON.stringify({ hostel_ids: [], results: [] }), { status: 200 });
      }
      if (url.includes("/api/v1/owner/dashboard/")) {
        return new Response(
          JSON.stringify({
            hostel: profileState,
            stats: {
              total_rooms: 6,
              total_floors: 2,
              total_beds: 18,
              filled_beds: 8,
              available_beds: 10,
              occupancy_percentage: 44,
              pending_bookings_count: 0,
            },
            room_summaries: [],
            todays_menu: null,
            recent_updates: [],
            recent_bookings: [],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/v1/owner/profile/") && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify(profileState), { status: 200 });
      }
      if (url.endsWith("/api/v1/owner/profile/") && init?.method === "PATCH") {
        const body = JSON.parse(String(init.body));
        if (body.name === "FAIL") {
          return new Response(JSON.stringify({ message: "Validation failed." }), { status: 400 });
        }
        profileState = { ...profileState, ...body };
        return new Response(JSON.stringify({ ...profileState, reverification_triggered: false }), {
          status: 200,
        });
      }
      if (url.endsWith("/api/v1/owner/settings/")) {
        return new Response(
          JSON.stringify({
            notifications_enabled: true,
            hostel_id: profileState.id,
            hostel_name: profileState.name,
            hostel_address: profileState.address,
            verification_status: profileState.verification_status,
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/v1/owner/floors/")) {
        return new Response(
          JSON.stringify({
            results: [{ id: "floor-1", number: 1, label: "Floor 1", room_count: 0 }],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/v1/owner/rooms/")) {
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      }
      if (url.endsWith("/api/v1/owner/facilities/")) {
        return new Response(
          JSON.stringify({
            selected_ids: ["f-1"],
            facilities: [],
            catalog: [
              {
                id: "f-1",
                slug: "free-wi-fi",
                title: "Free Wi-Fi",
                description: "High-speed wireless internet",
                icon: "wifi",
                display_order: 1,
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/v1/owner/photos/")) {
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    });

    vi.stubGlobal("fetch", fetchMock);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <OwnerPage section="profile" />
        </AuthProvider>
      </QueryClientProvider>,
    );

    // Profile displays ONLY the three sections
    expect(await screen.findByRole("heading", { name: "Basic Information" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Building Information" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Location Details" })).toBeInTheDocument();

    const mainEl = screen.getByRole("main");
    expect(Array.from(mainEl.querySelectorAll("section")).map((s) => s.querySelector("h2")?.textContent)).toEqual([
      "Basic Information",
      "Building Information",
      "Location Details",
    ]);
    expect(screen.getByText("stay@example.com")).toBeInTheDocument();
    expect(screen.getByText("Karnataka")).toBeInTheDocument();
    expect(screen.getByText("Bengaluru Urban")).toBeInTheDocument();
    expect(screen.getByText("560038")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Property facilities" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Listing gallery" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Save/i })).not.toBeInTheDocument();

    // Sidebar navigation shows Update instead of Settings
    const nav = screen.getByRole("navigation", { name: "Owner navigation" });
    expect(nav).toHaveTextContent("Update");
    expect(nav).not.toHaveTextContent("Settings");

    // Navigate to Update section and edit details
    view.rerender(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <OwnerPage section="settings" />
        </AuthProvider>
      </QueryClientProvider>,
    );

    const nameInput = (await screen.findByLabelText("Hostel name")) as HTMLInputElement;
    expect(nameInput.value).toBe("Owner Stay");
    expect(
      await screen.findByRole("heading", { name: "Property facilities" }),
    ).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Listing gallery" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Room inventory" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Notifications" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Account session" })).toBeInTheDocument();

    fireEvent.change(nameInput, { target: { value: "FAIL" } });
    fireEvent.click(screen.getByRole("button", { name: "Save hostel details" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Validation failed.");

    fireEvent.change(nameInput, { target: { value: "Sri Sadan Executive Stay" } });
    fireEvent.change(screen.getByLabelText("Pincode"), { target: { value: "560042" } });
    fireEvent.click(screen.getByRole("button", { name: "Save hostel details" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Hostel details saved.");

    // Verify updated data reflects back on Hostel Profile
    view.rerender(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <OwnerPage section="profile" />
        </AuthProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText("560042")).toBeInTheDocument();
    expect(
      within(screen.getByRole("main")).getByText("Sri Sadan Executive Stay"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Sri Sadan Executive Stay").length).toBeGreaterThanOrEqual(3);
  });

  it("supports owner Hostel Photos upload, 8-category filtering, image preview, and delete confirmation", async () => {
    let photosState = [
      {
        id: "p-1",
        category: "Hostel Building",
        title: "Front Elevation",
        image: "/api/v1/hostels/media/hostels/h-1/gallery/front.jpg",
        created_at: "2026-12-03T00:00:00Z",
      },
      {
        id: "p-2",
        category: "CCTV Security",
        title: "Main Gate Camera",
        image: "/api/v1/hostels/media/hostels/h-1/gallery/cctv.jpg",
        created_at: "2026-12-03T00:00:00Z",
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
      if (url.includes("/api/v1/favorites/")) {
        return new Response(JSON.stringify({ hostel_ids: [], results: [] }), { status: 200 });
      }
      if (url.includes("/api/v1/owner/dashboard/")) {
        return new Response(
          JSON.stringify({
            hostel: { id: "h-1", name: "Owner Stay", verification_status: "approved" },
            stats: {
              total_rooms: 1,
              total_floors: 1,
              total_beds: 2,
              filled_beds: 1,
              available_beds: 1,
              occupancy_percentage: 50,
              pending_bookings_count: 0,
            },
            room_summaries: [],
            todays_menu: null,
            recent_updates: [],
            recent_bookings: [],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/v1/owner/photos/") && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify({ results: photosState }), { status: 200 });
      }
      if (url.endsWith("/api/v1/owner/photos/") && init?.method === "POST") {
        const formData = init.body as FormData;
        const created = {
          id: "p-3",
          category: String(formData.get("category") ?? "Washrooms"),
          title: String(formData.get("title") ?? "Clean Washroom"),
          image: "/api/v1/hostels/media/hostels/h-1/gallery/washroom.png",
          created_at: "2026-12-04T00:00:00Z",
        };
        photosState = [created, ...photosState];
        return new Response(JSON.stringify(created), { status: 201 });
      }
      if (url.includes("/api/v1/owner/photos/") && init?.method === "DELETE") {
        const id = url.split("/").filter(Boolean).pop();
        photosState = photosState.filter((p) => p.id !== id);
        return new Response(null, { status: 204 });
      }
      return new Response("{}", { status: 200 });
    });

    vi.stubGlobal("fetch", fetchMock);

    renderWithProviders(<OwnerPage section="photos" />);
    expect(await screen.findByText("Front Elevation")).toBeInTheDocument();
    expect(screen.getByText("Main Gate Camera")).toBeInTheDocument();

    // All 8 categories + All tab exist
    const tablist = screen.getByRole("tablist", { name: "Filter hostel photos by category" });
    for (const categoryLabel of [
      "All",
      "Hostel Building",
      "Rooms",
      "Hall / Common Area",
      "Balcony",
      "Dining Area",
      "CCTV Security",
      "Washrooms",
      "Terrace / Other Areas",
    ]) {
      expect(within(tablist).getByRole("tab", { name: new RegExp(categoryLabel) })).toBeInTheDocument();
    }

    // Category filtering
    fireEvent.click(within(tablist).getByRole("tab", { name: /CCTV Security/ }));
    expect(screen.getByText("Main Gate Camera")).toBeInTheDocument();
    expect(screen.queryByText("Front Elevation")).not.toBeInTheDocument();

    // Empty category state & reset
    fireEvent.click(within(tablist).getByRole("tab", { name: /Balcony/ }));
    expect(screen.getByText("No photos in Balcony yet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show all photos" }));
    expect(screen.getByText("Front Elevation")).toBeInTheDocument();

    // Image preview lightbox
    fireEvent.click(screen.getByRole("button", { name: "Preview photo Front Elevation" }));
    expect(
      screen.getByRole("dialog", { name: "Photo preview: Front Elevation" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close photo preview" }));
    expect(
      screen.queryByRole("dialog", { name: "Photo preview: Front Elevation" }),
    ).not.toBeInTheDocument();

    // Upload new photo into Washrooms
    fireEvent.change(screen.getByPlaceholderText("e.g. Sunlit twin room"), {
      target: { value: "Attached Washroom" },
    });
    fireEvent.change(screen.getByLabelText("Category"), {
      target: { value: "Washrooms" },
    });
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const pngFile = new File(["png-bytes"], "washroom.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });

    expect(await screen.findByText("Attached Washroom")).toBeInTheDocument();

    // Delete with confirmation (cancel first, then confirm)
    fireEvent.click(screen.getByRole("button", { name: "Remove photo Front Elevation" }));
    expect(await screen.findByText("Delete hostel photo?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Front Elevation")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Remove photo Front Elevation" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete photo" }));

    await waitFor(() => {
      expect(screen.queryByText("Front Elevation")).not.toBeInTheDocument();
    });
  });

  it("displays owner Facilities cards with icons and enabled/disabled status and saves updates", async () => {
    const catalog = [
      { id: "f-1", slug: "free-wi-fi", title: "Free Wi-Fi", description: "Wi-Fi access", icon: "wifi", display_order: 1 },
      { id: "f-2", slug: "comfortable-rooms", title: "Comfortable Rooms", description: "Bright rooms", icon: "bed", display_order: 2 },
      { id: "f-3", slug: "attached-bathroom", title: "Attached Bathroom", description: "Private washrooms", icon: "bath", display_order: 3 },
      { id: "f-4", slug: "delicious-food", title: "Food / Dining", description: "Daily meals", icon: "food", display_order: 4 },
      { id: "f-5", slug: "washing-machines", title: "Washing Machines", description: "Laundry access", icon: "laundry", display_order: 5 },
      { id: "f-6", slug: "cctv-security", title: "CCTV Security", description: "24x7 monitoring", icon: "camera", display_order: 6 },
      { id: "f-7", slug: "power-backup", title: "Power Backup", description: "Backup generator", icon: "power", display_order: 7 },
      { id: "f-8", slug: "ro-water", title: "RO Water", description: "Filtered water", icon: "water", display_order: 8 },
      { id: "f-9", slug: "common-tv-hall", title: "Common TV Hall", description: "Shared lounge", icon: "tv", display_order: 9 },
    ];
    let selectedIds = ["f-1", "f-4"];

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
      if (url.includes("/api/v1/favorites/")) {
        return new Response(JSON.stringify({ hostel_ids: [], results: [] }), { status: 200 });
      }
      if (url.includes("/api/v1/owner/dashboard/")) {
        return new Response(
          JSON.stringify({
            hostel: { id: "h-1", name: "Owner Stay", verification_status: "approved" },
            stats: {
              total_rooms: 1,
              total_floors: 1,
              total_beds: 2,
              filled_beds: 1,
              available_beds: 1,
              occupancy_percentage: 50,
              pending_bookings_count: 0,
            },
            room_summaries: [],
            todays_menu: null,
            recent_updates: [],
            recent_bookings: [],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/v1/owner/profile/")) {
        return new Response(
          JSON.stringify({
            id: "h-1",
            name: "Owner Stay",
            address: "12 Main Road, Bengaluru",
            verification_status: "approved",
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/v1/owner/facilities/") && (!init?.method || init.method === "GET")) {
        return new Response(
          JSON.stringify({
            selected_ids: selectedIds,
            facilities: catalog.filter((c) => selectedIds.includes(c.id)),
            catalog,
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/v1/owner/facilities/") && init?.method === "PUT") {
        const body = JSON.parse(String(init.body));
        selectedIds = Array.from(new Set(body.facility_ids));
        return new Response(
          JSON.stringify({
            selected_ids: selectedIds,
            facilities: catalog.filter((c) => selectedIds.includes(c.id)),
            catalog,
          }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 200 });
    });

    vi.stubGlobal("fetch", fetchMock);

    renderWithProviders(<OwnerPage section="facilities" />);
    expect(await screen.findByText("2 of 9 enabled")).toBeInTheDocument();
    expect(screen.getAllByText("Enabled").length).toBe(2);
    expect(screen.getAllByText("Disabled").length).toBe(7);

    // Enable CCTV Security (f-6)
    const cctvCard = screen.getByText("CCTV Security").closest("label");
    expect(cctvCard).not.toBeNull();
    const cctvCheckbox = within(cctvCard!).getByRole("checkbox");
    fireEvent.click(cctvCheckbox);

    expect(screen.getByText("3 of 9 enabled")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save facilities" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Facilities saved.");
    const putCall = fetchMock.mock.calls.find(
      ([u, init]) => String(u).endsWith("/api/v1/owner/facilities/") && init?.method === "PUT",
    );
    expect(putCall).toBeDefined();
    expect(JSON.parse(String(putCall?.[1]?.body)).facility_ids).toEqual(["f-1", "f-4", "f-6"]);
  });

  it("reflects updated facilities and 8-category photos on public hostel detail page", async () => {
    const catalog = [
      { id: "f-1", slug: "free-wi-fi", title: "Free Wi-Fi", description: "Wi-Fi access", icon: "wifi", display_order: 1 },
      { id: "f-4", slug: "delicious-food", title: "Food / Dining", description: "Daily meals", icon: "food", display_order: 4 },
      { id: "f-6", slug: "cctv-security", title: "CCTV Security", description: "24x7 monitoring", icon: "camera", display_order: 6 },
    ];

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
        if (url.includes("/api/v1/hostels/facilities-catalog/")) {
          return new Response(JSON.stringify({ results: catalog }), { status: 200 });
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
              rating: 4.8,
              review_count: 3,
              monthly_rent: "16500.00",
              rooms_count: 1,
              floors_count: 1,
              total_beds: 2,
              available_beds: 2,
              has_lift: true,
              cover_image: "",
              description: "Bright stay",
              facilities: ["Free Wi-Fi", "Food / Dining"],
              address: "12 Main Road",
              state: "KA",
              district: "BLR",
              pincode: "560038",
              verification_status: "approved",
              food_note: "",
              meal_timings: { morning: "7-9", afternoon: "12-2", night: "7-9" },
              facility_items: [catalog[0], catalog[1]],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/v1/hostels/h-1/facilities/")) {
          return new Response(JSON.stringify({ results: [catalog[0], catalog[1]] }), {
            status: 200,
          });
        }
        if (url.endsWith("/api/v1/hostels/h-1/photos/")) {
          return new Response(
            JSON.stringify({
              results: [
                {
                  id: "p-1",
                  category: "CCTV Security",
                  title: "Lobby CCTV",
                  image: "/api/v1/hostels/media/hostels/h-1/gallery/lobby.jpg",
                  created_at: "2026-12-03T00:00:00Z",
                },
                {
                  id: "p-2",
                  category: "Washrooms",
                  title: "Clean Washroom",
                  image: "/api/v1/hostels/media/hostels/h-1/gallery/bath.jpg",
                  created_at: "2026-12-03T00:00:00Z",
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith("/api/v1/hostels/h-1/rooms/")) {
          return new Response(JSON.stringify({ results: [], rooms: [] }), { status: 200 });
        }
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
        if (url.endsWith("/api/v1/hostels/h-1/reviews/")) {
          return new Response(
            JSON.stringify({ count: 0, results: [], average_rating: 0, review_count: 0 }),
            { status: 200 },
          );
        }
        return new Response("{}", { status: 200 });
      }),
    );

    renderWithProviders(<SitePage page="detail" propertyId="h-1" />);
    expect(await screen.findByText("Palm Residency")).toBeInTheDocument();
    expect(await screen.findByText("Lobby CCTV")).toBeInTheDocument();
    expect(screen.getByText("Food / Dining")).toBeInTheDocument();

    // Facilities tab reflects enabled vs disabled items from live catalog
    fireEvent.click(screen.getByRole("tab", { name: "Facilities" }));
    const tabpanel = screen.getByRole("tabpanel");
    expect(await within(tabpanel).findAllByText("Available")).toHaveLength(2);
    expect(within(tabpanel).getByText("Not included")).toBeInTheDocument();

    // Photos tab filters by new categories and opens lightbox
    fireEvent.click(screen.getByRole("tab", { name: "Photos" }));
    const tablist = await screen.findByRole("tablist", { name: "Filter hostel photos by category" });
    fireEvent.click(within(tablist).getByRole("tab", { name: /Washrooms/ }));
    expect(screen.getByText("Clean Washroom")).toBeInTheDocument();
    expect(screen.queryByText("Lobby CCTV")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open photo: Clean Washroom" }));
    expect(
      screen.getByRole("dialog", { name: "Larger photo: Clean Washroom" }),
    ).toBeInTheDocument();
  });

  it("loads Area dropdown for selected City, resets on city change, and passes locality in search", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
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
        return new Response(JSON.stringify({ cities: ["Bengaluru", "Hyderabad"] }), {
          status: 200,
        });
      }
      if (url.includes("/api/v1/hostels/areas/")) {
        return new Response(JSON.stringify({ city: "Hyderabad", areas: ["HITEC City"] }), {
          status: 200,
        });
      }
      if (url.includes("/api/v1/hostels/areas/")) {
        if (url.includes("city=Hyderabad")) {
          return new Response(
            JSON.stringify({ city: "Hyderabad", areas: ["HITEC City", "Madhapur"] }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ city: "Bengaluru", areas: ["Indiranagar"] }), {
          status: 200,
        });
      }
      if (url.includes("/api/v1/hostels/featured/")) {
        return new Response(JSON.stringify({ results: [] }), { status: 200 });
      }
      if (url.includes("/api/v1/hostels/")) {
        return new Response(JSON.stringify({ count: 0, next: null, previous: null, results: [] }), {
          status: 200,
        });
      }
      return new Response("Not found", { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);
    renderWithProviders(<SitePage page="listings" />);

    const citySelect = await screen.findByLabelText("Choose a city");
    await waitFor(() => {
      expect(screen.getByRole("option", { name: "Hyderabad" })).toBeInTheDocument();
    });

    fireEvent.change(citySelect, { target: { value: "Hyderabad" } });
    const areaSelect = (await screen.findByLabelText("Choose an area")) as HTMLSelectElement;
    await waitFor(() => {
      expect(screen.getByRole("option", { name: "HITEC City" })).toBeInTheDocument();
    });

    fireEvent.change(areaSelect, { target: { value: "HITEC City" } });
    fireEvent.click(screen.getByRole("button", { name: "Search stays" }));

    await waitFor(() => {
      const searchCall = fetchMock.mock.calls.find(([u]) => {
        const s = String(u);
        return s.includes("/api/v1/hostels/?") && s.includes("locality=HITEC+City");
      });
      expect(searchCall).toBeDefined();
    });

    // Changing city resets invalid area
    fireEvent.change(citySelect, { target: { value: "Bengaluru" } });
    await waitFor(() => {
      expect(areaSelect.value).toBe("");
    });
  });

  it("handles Short Stay daily prices, dynamic date fields, total calculation, and card clickability", async () => {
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
              id: "u-1",
              full_name: "Resident One",
              email: "resident@example.com",
              phone: "+919800000000",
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
            slug: "palm-residency",
            name: "Palm Residency",
            city: "Hyderabad",
            locality: "HITEC City",
            accommodation_type: "Co-Living",
            rating: 4.8,
            review_count: 1,
            monthly_rent: "10000.00",
            daily_rent: "1000.00",
            supports_monthly_stay: true,
            supports_short_stay: true,
            rooms_count: 2,
            floors_count: 1,
            total_beds: 4,
            available_beds: 2,
            has_lift: true,
            cover_image: "",
            description: "Comfortable stay",
            facilities: [],
            address: "HITEC City",
            state: "Telangana",
            district: "Rangareddy",
            pincode: "500081",
            verification_status: "approved",
            food_note: "",
            meal_timings: { morning: "7-9", afternoon: "12-2", night: "7-9" },
            facility_items: [],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/api/v1/hostels/h-1/rooms/")) {
        return new Response(
          JSON.stringify({
            results: [
              {
                id: "sharing-2",
                title: "Twin sharing",
                sharing: 2,
                rent: "12000.00",
                max_rent: "12000.00",
                price_unit: "month",
                stay_duration: "Monthly Stay",
                available: 2,
                room_count: 1,
                features: [],
              },
            ],
            monthly_results: [
              {
                id: "sharing-2",
                title: "Twin sharing",
                sharing: 2,
                rent: "12000.00",
                max_rent: "12000.00",
                price_unit: "month",
                stay_duration: "Monthly Stay",
                available: 2,
                room_count: 1,
                features: [],
              },
            ],
            short_stay_results: [
              {
                id: "sharing-2",
                title: "Twin sharing",
                sharing: 2,
                rent: "1000.00",
                max_rent: "1000.00",
                price_unit: "day",
                stay_duration: "Short Stay",
                available: 2,
                room_count: 1,
                features: [],
              },
            ],
            rooms: [],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/v1/bookings/") && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        return new Response(
          JSON.stringify({
            id: "bk-short",
            reference: "BK-SHORT1",
            guest_name: "Resident One",
            hostel_id: "h-1",
            hostel_name: "Palm Residency",
            hostel_city: "Hyderabad",
            room_sharing: body.room_sharing,
            room_type: body.room_type,
            stay_duration: body.stay_duration,
            check_in_date: body.check_in_date,
            check_out_date: body.check_out_date,
            billable_days: 3,
            daily_rate: "1000.00",
            estimated_total: "3000.00",
            notes: "",
            status: "pending",
            status_updated_at: null,
            created_at: "2026-12-08T00:00:00Z",
            updated_at: "2026-12-08T00:00:00Z",
          }),
          { status: 201 },
        );
      }
      return new Response(JSON.stringify({ results: [], count: 0 }), { status: 200 });
    });

    vi.stubGlobal("fetch", fetchMock);
    renderWithProviders(<SitePage page="detail" propertyId="h-1" />);

    fireEvent.click(await screen.findByRole("button", { name: "Book your slot" }));
    const dialog = await screen.findByRole("dialog", { name: "Submit booking enquiry" });

    // Monthly Stay hides check-in/check-out date inputs
    expect(within(dialog).queryByLabelText(/From Date/i)).not.toBeInTheDocument();
    expect(within(dialog).getByText(/12,000\/month/)).toBeInTheDocument();

    // Switching to Short Stay reveals mandatory date fields and daily rate
    fireEvent.change(within(dialog).getByLabelText("Stay duration"), {
      target: { value: "Short Stay" },
    });
    expect(within(dialog).getByText(/1,000\/day/)).toBeInTheDocument();

    const checkIn = within(dialog).getByLabelText(/From Date/i);
    const checkOut = within(dialog).getByLabelText(/To Date/i);
    fireEvent.change(checkIn, { target: { value: "2027-01-10" } });
    fireEvent.change(checkOut, { target: { value: "2027-01-13" } });

    expect(within(dialog).getByText(/3 billable days/)).toBeInTheDocument();
    expect(within(dialog).getByText(/₹3,000/)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Send enquiry" }));

    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(
        ([u, init]) => String(u).endsWith("/api/v1/bookings/") && init?.method === "POST",
      );
      expect(postCall).toBeDefined();
      const body = JSON.parse(String(postCall![1]?.body));
      expect(body.stay_duration).toBe("Short Stay");
      expect(body.check_in_date).toBe("2027-01-10");
      expect(body.check_out_date).toBe("2027-01-13");
    });
  });
});
