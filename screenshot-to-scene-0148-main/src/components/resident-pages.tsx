import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  BedDouble,
  Building2,
  House,
  Image,
  LogOut,
  Menu,
  Star,
  ShieldCheck,
  Utensils,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/brand";
import { logoutAccount } from "@/lib/api/auth";
import { listMyBookings } from "@/lib/api/bookings";
import {
  getHostelDetail,
  getHostelRooms,
  getHostelFacilities,
  getHostelFoodMenu,
  getHostelPhotos,
  getHostelReviews,
} from "@/lib/api/hostels";
import { useAuth } from "@/lib/auth-context";
import type {
  BookingDto,
  FacilityDto,
  FoodMenuResponseDto,
  HostelDetailDto,
  HostelPhotoDto,
  ReviewDto,
  RoomDto,
} from "@/lib/api/types";

type ResidentSection = "dashboard" | "profile" | "facilities" | "rooms" | "food" | "photos" | "reviews";

const residentNav: {
  to: string;
  label: string;
  key: ResidentSection;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { to: "/resident/dashboard", label: "Dashboard", key: "dashboard", icon: House },
  { to: "/resident/dashboard", label: "Hostel Profile", key: "profile", icon: Building2 },
  { to: "/resident/dashboard", label: "Facilities", key: "facilities", icon: ShieldCheck },
  { to: "/resident/dashboard", label: "Rooms & Sharing", key: "rooms", icon: BedDouble },
  { to: "/resident/dashboard", label: "Food Menu", key: "food", icon: Utensils },
  { to: "/resident/dashboard", label: "Photos", key: "photos", icon: Image },
  { to: "/resident/dashboard", label: "Reviews", key: "reviews", icon: Star },
] as const;

const AUTH_PATHS = new Set(["/login", "/forgot-password", "/create-password"]);

export function ResidentShell({ children, active }: { children: React.ReactNode; active: string }) {
  const navigate = useNavigate();
  const { user, authReady, isAuthenticated, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!authReady) return;
    if (!isAuthenticated) {
      const currentPath =
        typeof window !== "undefined" ? window.location.pathname : "/resident/dashboard";
      if (!AUTH_PATHS.has(currentPath)) {
        void navigate({ to: "/login", search: { redirect: currentPath } as never });
      }
    }
  }, [authReady, isAuthenticated, navigate]);

  if (!authReady || (!isAuthenticated && typeof window !== "undefined")) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page-tint px-4">
        <p className="text-sm font-semibold text-muted-foreground">Loading resident workspace...</p>
      </div>
    );
  }

  if (user && user.role !== "resident") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page-tint px-4">
        <div className="max-w-md rounded-lg border border-border bg-card p-6 text-center shadow-soft">
          <h1 className="text-xl font-extrabold">Resident access required</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account ({user.email}) is registered as a property owner. Please sign in with a
            resident account to access the resident workspace.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Button variant="secondary" asChild>
              <Link to="/verified-listings">Browse stays</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    await logout();
    toast.success("Logged out.");
    void navigate({ to: "/login" });
  };

  const initials = (user?.full_name || "SR")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "SR";

  return (
    <div className="min-h-screen bg-page-tint text-foreground">
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[272px] flex-col border-r border-border bg-card transition-transform lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex h-[76px] items-center justify-between border-b border-border px-5">
          <Brand />
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Close navigation" onClick={() => setMobileOpen(false)}>
            <X />
          </Button>
        </div>
        <div className="px-5 pb-2 pt-6 text-[0.68rem] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
          Resident workspace
        </div>
        <nav className="dashboard-scrollbar flex-1 space-y-1 overflow-y-auto px-3 pb-5" aria-label="Resident navigation">
          {residentNav.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.key;
            return (
              <Link
                key={item.key}
                to={item.to}
                search={{ section: item.key }}
                onClick={() => setMobileOpen(false)}
                className={`flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-semibold transition-colors ${isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-border p-4">
          <div className="flex items-center gap-3 rounded-md bg-muted p-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-sm font-extrabold text-secondary-foreground">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{user?.full_name || "Resident"}</p>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
            </div>
          </div>
          <Link to="/" className="mt-3 block px-2 text-xs font-semibold text-muted-foreground hover:text-primary">
            Back to SRI SADAN
          </Link>
        </div>
      </aside>
      <div className="min-h-screen lg:pl-[272px]">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>
              <Menu />
            </Button>
            <span className="hidden text-sm font-semibold text-muted-foreground sm:block">Resident workspace</span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => { void handleLogout(); }} className="flex w-full items-center gap-2 rounded-sm px-3 py-2 text-left text-sm text-destructive hover:bg-muted">
              <LogOut className="size-4" /> Log out
            </button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1500px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
          {children}
        </main>
      </div>
    </div>
  );
}

export function ResidentPage({ section }: { section: string }) {
  const { isAuthenticated } = useAuth();
  const bookingsQuery = useQuery({
    queryKey: ["my-bookings"],
    queryFn: () => listMyBookings(1),
    enabled: Boolean(isAuthenticated),
    staleTime: 30_000,
  });

  if (bookingsQuery.isLoading) {
    return <ResidentLoading />;
  }

  if (bookingsQuery.error) {
    return (
      <div className="text-center py-20">
        <p className="text-sm text-destructive">Unable to load your bookings. Please try again later.</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Refresh
        </Button>
      </div>
    );
  }

  const bookings: BookingDto[] = bookingsQuery.data?.results ?? [];
  const hostelId =
    bookings.find((b) => b.status === "confirmed")?.hostel_id ||
    bookings[0]?.hostel_id ||
    null;

  if (!hostelId) {
    return <ResidentNoHostel bookings={bookings} />;
  }

  const detailQuery = useQuery({
    queryKey: ["hostel", "detail", hostelId],
    queryFn: () => getHostelDetail(hostelId),
    enabled: Boolean(hostelId),
  });

  if (detailQuery.isError) {
    return (
      <div className="text-center py-20">
        <p className="text-sm text-destructive">Unable to load your hostel details. Please try again later.</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Refresh
        </Button>
      </div>
    );
  }

  const roomsQuery = useQuery({
    queryKey: ["hostel", "rooms", hostelId],
    queryFn: () => getHostelRooms(hostelId),
    enabled: Boolean(hostelId),
  });

  const facilitiesQuery = useQuery({
    queryKey: ["hostel", "facilities", hostelId],
    queryFn: () => getHostelFacilities(hostelId),
    enabled: Boolean(hostelId),
  });

  const foodMenuQuery = useQuery({
    queryKey: ["hostel", "food-menu", hostelId],
    queryFn: () => getHostelFoodMenu(hostelId),
    enabled: Boolean(hostelId),
  });

  const photosQuery = useQuery({
    queryKey: ["hostel", "photos", hostelId],
    queryFn: () => getHostelPhotos(hostelId),
    enabled: Boolean(hostelId),
  });

  const reviewsQuery = useQuery({
    queryKey: ["hostel", "reviews", hostelId],
    queryFn: () => getHostelReviews(hostelId),
    enabled: Boolean(hostelId),
  });

  const hostel = detailQuery.data;

  if (detailQuery.isLoading || !hostel) {
    return <ResidentLoading />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">
            {section === "profile" ? "Hostel Profile" : "Resident Dashboard"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {section === "profile" ? "View your hostel profile details below. All information is read-only." : "View your hostel information below. All sections are read-only."}
          </p>
        </div>
      </div>

      {hostel && (
        <HostelInfoCard hostel={hostel} />
      )}

      {section === "dashboard" && (
        <ResidentDashboardSection bookings={bookings} hostel={hostel} />
      )}
      {section === "profile" && (
        <ResidentHostelProfileSection hostel={hostel} />
      )}
      {section === "facilities" && (
        <ResidentFacilitiesSection facilities={facilitiesQuery.data?.results ?? []} />
      )}
      {section === "rooms" && (
        <ResidentRoomsSection rooms={roomsQuery.data?.rooms ?? []} />
      )}
      {section === "food" && (
        <ResidentFoodMenuSection foodMenu={foodMenuQuery.data} />
      )}
      {section === "photos" && (
        <ResidentPhotosSection photos={photosQuery.data?.results ?? []} />
      )}
      {section === "reviews" && (
        <ResidentReviewsSection reviews={reviewsQuery.data?.results ?? []} />
      )}
    </div>
  );
}

function ResidentLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-page-tint">
      <p className="text-sm font-semibold text-muted-foreground">Loading resident workspace...</p>
    </div>
  );
}

function ResidentNoHostel({ bookings }: { bookings: BookingDto[] }) {
  return (
    <div className="text-center py-20">
      <p className="text-sm text-muted-foreground">
        No hostel is associated with your account yet. Your booking enquiries:
      </p>
      <div className="mt-6 max-w-md mx-auto space-y-3">
        {bookings.length === 0 ? (
          <p className="text-sm text-muted-foreground">No booking enquiries found.</p>
        ) : (
          bookings.map((b) => (
            <div key={b.id} className="rounded-md border border-border bg-card p-3">
              <p className="text-sm font-semibold">{b.hostel_name}</p>
              <p className="text-xs text-muted-foreground">{b.status}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function HostelInfoCard({ hostel }: { hostel: HostelDetailDto }) {
  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-bold">{hostel.name}</h2>
          <p className="text-sm text-muted-foreground">
            {hostel.city}, {hostel.locality} &middot; {hostel.accommodation_type}
          </p>
        </div>
        <div className="text-right">
          <p className="text-lg font-extrabold text-primary">
            ₹{Math.round(Number(hostel.monthly_rent || 0))}/month
          </p>
          {hostel.daily_rent && (
            <p className="text-sm text-muted-foreground">
              ₹{Math.round(Number(hostel.daily_rent))}/day
            </p>
          )}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{hostel.description}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {hostel.facilities?.slice(0, 8).map((f) => (
          <span
            key={f}
            className="text-xs px-2 py-1 rounded-md bg-muted text-muted-foreground"
          >
            {f}
          </span>
        ))}
      </div>
    </div>
  );
}

function ResidentHostelProfileSection({ hostel }: { hostel: HostelDetailDto }) {
  const coverImage = hostel.cover_image;
  const addressParts = [hostel.address, hostel.locality, hostel.city, hostel.state, hostel.pincode]
    .filter(Boolean)
    .join(", ");
  const mapsUrl = addressParts
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressParts)}`
    : null;

  return (
    <div className="space-y-5">
      <Panel title="Hostel Profile">
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <div className="col-span-2 lg:col-span-3">
            {coverImage ? (
              <img
                src={coverImage}
                alt={`${hostel.name} building`}
                className="w-full h-48 object-cover rounded-lg border border-border"
              />
            ) : (
              <div className="w-full h-48 rounded-lg border border-border bg-muted flex items-center justify-center">
                <p className="text-sm text-muted-foreground">No building photograph available</p>
              </div>
            )}
          </div>
          <div className="col-span-1 lg:col-span-1 space-y-3">
            <ProfileDetailField label="Hostel Name" value={hostel.name} />
            <ProfileDetailField label="Contact Number" value={hostel.contact_phone} />
            <ProfileDetailField
              label="Email ID"
              value={hostel.contact_email || "Not provided"}
            />
          </div>
        </div>
        <div className="mt-4">
          <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Description
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {hostel.description || "No description provided."}
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-md bg-muted p-4">
            <p className="text-xs font-semibold text-muted-foreground">Total Floors</p>
            <p className="mt-1 text-2xl font-extrabold text-foreground">
              {hostel.floors_count}
            </p>
          </div>
          <div className="rounded-md bg-muted p-4">
            <p className="text-xs font-semibold text-muted-foreground">Total Rooms</p>
            <p className="mt-1 text-2xl font-extrabold text-foreground">
              {hostel.rooms_count}
            </p>
          </div>
          <div className="rounded-md bg-muted p-4">
            <p className="text-xs font-semibold text-muted-foreground">Total Beds</p>
            <p className="mt-1 text-2xl font-extrabold text-foreground">
              {hostel.total_beds}
            </p>
          </div>
        </div>
        <div className="mt-4">
          <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Hostel Features
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            {hostel.facility_items?.map((f) => (
              <span
                key={f.id}
                className="text-xs px-2 py-1 rounded-md bg-muted text-muted-foreground"
              >
                {f.title}
              </span>
            ))}
          </div>
        </div>
        <div className="mt-4">
          <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Address
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{hostel.address}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <ProfileDetailField label="City" value={hostel.city} />
          <ProfileDetailField label="Locality" value={hostel.locality} />
          <ProfileDetailField label="State" value={hostel.state || "Not provided"} />
          <ProfileDetailField label="Pincode" value={hostel.pincode || "Not provided"} />
        </div>
      </Panel>

      <Panel title="Hostel Location">
        {mapsUrl ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              View the hostel location on Google Maps. Click below to open in Google Maps.
            </p>
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-4 py-2 text-sm font-semibold text-primary hover:bg-muted transition-colors"
            >
              <span className="text-[16px]">📍</span>
              Open in Google Maps
            </a>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
            Location information is not available for this hostel.
          </div>
        )}
      </Panel>

      <Panel title="Gallery Photographs">
        {hostel.cover_image ? (
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
            <img
              src={hostel.cover_image}
              alt={`${hostel.name} building`}
              className="w-full h-32 object-cover rounded-lg border border-border"
            />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No photographs available.</p>
        )}
      </Panel>
    </div>
  );
}

function ProfileDetailField({
  label,
  value,
  fullWidth = false,
}: {
  label: string;
  value: string;
  fullWidth?: boolean;
}) {
  return (
    <div className={`rounded-md bg-muted p-4 ${fullWidth ? "col-span-full" : ""}`}>
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm text-foreground">{value}</p>
    </div>
  );
}

function ResidentDashboardSection({ bookings, hostel }: { bookings: BookingDto[]; hostel: HostelDetailDto }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Panel title="Your booking enquiries">
        {bookings.length === 0 ? (
          <p className="text-sm text-muted-foreground">No booking enquiries found.</p>
        ) : (
          <div className="space-y-3">
            {bookings.map((b) => (
              <div key={b.id} className="rounded-md border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-3 mb-2">
                  <p className="text-sm font-semibold">{b.hostel_name}</p>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                    b.status === "pending" ? "bg-yellow-100 text-yellow-800" :
                    b.status === "confirmed" ? "bg-green-100 text-green-800" :
                    "bg-gray-100 text-gray-800"
                  }`}>
                    {b.status.charAt(0).toUpperCase() + b.status.slice(1)}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {b.room_type} &middot; {b.stay_duration}
                  {b.check_in_date ? ` &middot; Check-in: ${b.check_in_date}` : ""}
                  {b.check_out_date ? ` &middot; Check-out: ${b.check_out_date}` : ""}
                </p>
                {b.estimated_total && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Estimated: ₹{b.estimated_total}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel title="Hostel overview">
        <p className="text-sm text-muted-foreground">
          {hostel.description || "No description available."}
        </p>
        <div className="mt-3 space-y-2 text-sm">
          <p className="flex justify-between">
            <span className="text-muted-foreground">Address</span>
            <span>{hostel.address}</span>
          </p>
          <p className="flex justify-between">
            <span className="text-muted-foreground">City / Locality</span>
            <span>{hostel.city}, {hostel.locality}</span>
          </p>
          <p className="flex justify-between">
            <span className="text-muted-foreground">Accommodation</span>
            <span>{hostel.accommodation_type}</span>
          </p>
          <p className="flex justify-between">
            <span className="text-muted-foreground">Lift</span>
            <span>{hostel.has_lift ? "Yes" : "No"}</span>
          </p>
        </div>
      </Panel>

      <Panel title="Meal timings">
        <div className="space-y-2 text-sm">
          <p className="flex justify-between">
            <span className="text-muted-foreground">Breakfast</span>
            <span>{hostel.meal_timings.morning}</span>
          </p>
          <p className="flex justify-between">
            <span className="text-muted-foreground">Lunch</span>
            <span>{hostel.meal_timings.afternoon}</span>
          </p>
          <p className="flex justify-between">
            <span className="text-muted-foreground">Dinner</span>
            <span>{hostel.meal_timings.night}</span>
          </p>
        </div>
        {hostel.food_note && (
          <p className="mt-3 text-xs text-muted-foreground">{hostel.food_note}</p>
        )}
      </Panel>
    </div>
  );
}

function ResidentFacilitiesSection({ facilities }: { facilities: FacilityDto[] }) {
  return (
    <Panel title="Hostel facilities">
      {facilities.length === 0 ? (
        <p className="text-sm text-muted-foreground">No facilities listed.</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
          {facilities.map((f) => (
            <div key={f.id} className="rounded-md border border-border bg-card p-3">
              <p className="text-sm font-semibold">{f.title}</p>
              {f.description && (
                <p className="text-xs text-muted-foreground mt-1">{f.description}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function ResidentRoomsSection({ rooms }: { rooms: RoomDto[] }) {
  return (
    <Panel title="Rooms & sharing">
      {rooms.length === 0 ? (
        <p className="text-sm text-muted-foreground">No rooms listed.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((r) => (
            <div key={r.id} className="rounded-md border border-border bg-card p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-semibold">{r.room_number}</p>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                  {r.sharing}-sharing
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Floor {r.floor_number} &middot; {r.available_beds} of {r.total_beds} beds available
              </p>
              <p className="text-sm font-bold mt-2">
                ₹{Math.round(Number(r.monthly_rent || 0))}/month
              </p>
              {r.daily_rent && (
                <p className="text-xs text-muted-foreground">
                  ₹{Math.round(Number(r.daily_rent))}/day
                </p>
              )}
              {r.features.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {r.features.slice(0, 4).map((feat) => (
                    <span key={feat} className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                      {feat}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function ResidentFoodMenuSection({ foodMenu }: { foodMenu: FoodMenuResponseDto | undefined }) {
  return (
    <Panel title="Weekly food menu">
      {!foodMenu || foodMenu.menu.length === 0 ? (
        <p className="text-sm text-muted-foreground">No food menu configured.</p>
      ) : (
        <div className="space-y-3">
          {foodMenu.menu.map((day) => (
            <div key={day.day_of_week} className="rounded-md border border-border bg-card p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-semibold">{day.day}</span>
                <span className="text-xs text-muted-foreground">Day {day.day_of_week}</span>
              </div>
              <div className="grid gap-1 sm:grid-cols-3">
                <div>
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase">Breakfast</p>
                  <p className="text-sm">{day.morning}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase">Lunch</p>
                  <p className="text-sm">{day.afternoon}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase">Dinner</p>
                  <p className="text-sm">{day.night}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {foodMenu?.food_note && (
        <p className="mt-3 text-xs text-muted-foreground">{foodMenu.food_note}</p>
      )}
    </Panel>
  );
}

function ResidentPhotosSection({ photos }: { photos: HostelPhotoDto[] }) {
  return (
    <Panel title="Hostel photos">
      {photos.length === 0 ? (
        <p className="text-sm text-muted-foreground">No photos available.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {photos.map((p) => (
            <div key={p.id} className="aspect-square rounded-md border border-border bg-muted overflow-hidden">
              <img
                src={p.image}
                alt={p.title}
                className="w-full h-full object-cover"
                loading="lazy"
              />
              <p className="mt-1 text-xs text-muted-foreground truncate">{p.title}</p>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function ResidentReviewsSection({ reviews }: { reviews: ReviewDto[] }) {
  return (
    <Panel title="Resident reviews">
      {reviews.length === 0 ? (
        <p className="text-sm text-muted-foreground">No reviews yet.</p>
      ) : (
        <div className="space-y-4">
          {reviews.map((r) => (
            <div key={r.id} className="rounded-md border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-sm font-semibold">{r.resident_name}</p>
                <span className="text-xs font-semibold text-muted-foreground">{r.status}</span>
              </div>
              <div className="flex items-center gap-1 mb-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <span
                    key={star}
                    className={`text-xs ${
                      star <= r.rating ? "text-yellow-400" : "text-muted-foreground"
                    }`}
                  >
                    ★
                  </span>
                ))}
              </div>
              <p className="text-sm">{r.comment}</p>
              {r.owner_reply && (
                <div className="mt-3 rounded-md bg-muted p-3">
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase">Owner reply</p>
                  <p className="text-sm mt-1">{r.owner_reply}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function Panel({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <h3 className="text-sm font-bold mb-4">{title}</h3>
      {children}
    </div>
  );
}
