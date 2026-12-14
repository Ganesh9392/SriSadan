import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowDownToLine,
  BedDouble,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Expand,
  Image as ImageIcon,
  LogOut,
  Minus,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getFacilityIcon } from "@/components/facility-icon";
import { OwnerShell } from "@/components/owner-shell";
import { ApiClientError, formatApiErrorMessage } from "@/lib/api/client";
import { getHostelAreas, getHostelCities } from "@/lib/api/hostels";
import {
  createOwnerFloor,
  createOwnerRoom,
  createOwnerUpdate,
  deleteOwnerFloor,
  deleteOwnerPhoto,
  deleteOwnerRoom,
  downloadOwnerReportCsv,
  getOwnerDashboard,
  getOwnerFacilities,
  getOwnerFoodMenu,
  getOwnerProfile,
  getOwnerReports,
  getOwnerSettings,
  listOwnerBookings,
  listOwnerFloors,
  listOwnerPhotos,
  listOwnerReviews,
  listOwnerRooms,
  listOwnerUpdates,
  replyToOwnerReview,
  updateOwnerBookingStatus,
  updateOwnerFacilities,
  updateOwnerFoodMenu,
  updateOwnerProfile,
  updateOwnerRoom,
  updateOwnerRoomOccupancy,
  updateOwnerSettings,
  uploadOwnerCoverImage,
  uploadOwnerPhoto,
} from "@/lib/api/owner";
import type {
  AccommodationType,
  BookingDto,
  FoodMenuDayDto,
  HostelPhotoDto,
  PhotoCategory,
  VerificationStatus,
} from "@/lib/api/types";
import { useAuth } from "@/lib/auth-context";
import {
  ACCOMMODATION_TYPES,
  GALLERY_CATEGORIES,
  formatDisplayDate,
  formatINR,
  normalizeFacilityTitle,
  normalizePhotoCategory,
} from "@/lib/stays-data";

const SECTIONS = [
  "dashboard",
  "profile",
  "rooms",
  "beds",
  "facilities",
  "food",
  "photos",
  "bookings",
  "reviews",
  "updates",
  "reports",
  "settings",
] as const;
type OwnerSection = (typeof SECTIONS)[number];

const SECTION_INFO: Record<OwnerSection, { nav: string; title: string; description: string }> = {
  dashboard: {
    nav: "Dashboard",
    title: "Good morning, owner",
    description: "Here’s a clear view of your property today.",
  },
  profile: {
    nav: "Hostel Profile",
    title: "Hostel profile",
    description: "View your hostel's basic, building, and location details.",
  },
  rooms: {
    nav: "Rooms & Floors",
    title: "Rooms & floors",
    description: "Organize your building and room inventory.",
  },
  beds: {
    nav: "Beds & Occupancy",
    title: "Beds & occupancy",
    description: "Update availability as residents move in or out.",
  },
  facilities: {
    nav: "Facilities",
    title: "Facilities",
    description: "Choose the amenities included at your property.",
  },
  food: {
    nav: "Food Menu",
    title: "Food menu",
    description: "Manage your weekly meals, timings, and notes.",
  },
  photos: {
    nav: "Hostel Photos",
    title: "Hostel photos",
    description: "Manage the images shown on your public listing.",
  },
  bookings: {
    nav: "Bookings",
    title: "Bookings & enquiries",
    description: "Keep track of resident enquiries and their next steps.",
  },
  reviews: {
    nav: "Reviews",
    title: "Resident reviews",
    description: "See what residents are saying and respond thoughtfully.",
  },
  updates: {
    nav: "Weekly Updates",
    title: "Weekly updates",
    description: "Keep residents in the loop with timely notices.",
  },
  reports: {
    nav: "Reports",
    title: "Reports",
    description: "Review a snapshot of rooms, beds, and enquiries.",
  },
  settings: {
    nav: "Update",
    title: "Update",
    description: "Update your hostel details, features, photos, and workspace preferences.",
  },
};

export function OwnerPage({ section }: { section: OwnerSection }) {
  const info = SECTION_INFO[section];
  return (
    <OwnerShell active={info.nav}>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary">
            {section === "dashboard" ? "SRI SADAN owner workspace" : "Property management"}
          </p>
          <h1 className="mt-2 text-3xl font-extrabold text-foreground">{info.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{info.description}</p>
        </div>
        {section !== "dashboard" && (
          <Button variant="outline" asChild>
            <Link to="/owner/dashboard">Back to dashboard</Link>
          </Button>
        )}
      </div>
      <OwnerContent section={section} />
    </OwnerShell>
  );
}

function OnboardingRequiredCard() {
  return (
    <div className="rounded-lg border border-border bg-card p-7 shadow-soft">
      <h2 className="text-xl font-extrabold text-foreground">Submit your hostel to get started</h2>
      <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
        Your owner account does not have a property listing yet. Submit your hostel details so you
        can configure rooms, facilities, meals, and photos while our team schedules physical
        verification.
      </p>
      <Button variant="secondary" className="mt-5" asChild>
        <Link to="/list-your-hostel">List your hostel</Link>
      </Button>
    </div>
  );
}

function VerificationBanner({
  status,
  rejectionReason,
}: {
  status: VerificationStatus;
  rejectionReason?: string;
}) {
  if (status === "approved") return null;
  const copy =
    status === "pending"
      ? "Pending physical verification: You can set up your profile, rooms, menus, and photos now. Your listing will appear publicly once approved by our team."
      : status === "rejected"
        ? `Listing not approved${rejectionReason ? `: ${rejectionReason}` : "."} Update your profile details for review.`
        : "Your listing is currently suspended and hidden from public search.";

  return (
    <div className="mb-5 rounded-lg border border-border bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground">
      {copy}
    </div>
  );
}

function OwnerContent({ section }: { section: OwnerSection }) {
  const { user } = useAuth();
  if (user && !user.has_hostel && section !== "settings") {
    return <OnboardingRequiredCard />;
  }

  switch (section) {
    case "dashboard":
      return <Dashboard />;
    case "profile":
      return <HostelProfileView />;
    case "rooms":
      return <RoomsManager />;
    case "beds":
      return <BedsManager />;
    case "facilities":
      return <FacilitiesManager />;
    case "food":
      return <FoodManager />;
    case "photos":
      return <PhotosManager />;
    case "bookings":
      return <BookingsManager />;
    case "reviews":
      return <ReviewsManager />;
    case "updates":
      return <UpdatesManager />;
    case "reports":
      return <Reports />;
    case "settings":
      return <UpdatePage />;
  }
}

function isHostelNotFoundError(err: unknown): boolean {
  return err instanceof ApiClientError && (err.code === "hostel_not_found" || err.status === 404);
}

function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 className="font-bold">{title}</h2>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function Stat({
  title,
  value,
  note,
  icon: Icon,
}: {
  title: string;
  value: string | number;
  note: string;
  icon: typeof BedDouble;
}) {
  return (
    <article className="rounded-lg border border-border bg-card p-4 shadow-soft sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="text-sm font-semibold text-muted-foreground">{title}</span>
        <span className="grid size-9 place-items-center rounded-md bg-accent text-primary">
          <Icon className="size-[18px]" />
        </span>
      </div>
      <p className="mt-4 text-3xl font-extrabold text-foreground">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </article>
  );
}

function OccupancyBar({ occupied, total }: { occupied: number; total: number }) {
  const percent = total > 0 ? Math.round((occupied / total) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <progress
        className="h-2 w-full accent-primary"
        value={percent}
        max={100}
        aria-label={`${percent}% occupancy`}
      />
      <span className="w-10 shrink-0 text-right text-xs font-bold text-muted-foreground">
        {percent}%
      </span>
    </div>
  );
}

function Dashboard() {
  const dashboardQuery = useQuery({
    queryKey: ["owner", "dashboard"],
    queryFn: getOwnerDashboard,
    retry: false,
  });

  if (dashboardQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />;
  }
  if (dashboardQuery.isError) {
    if (isHostelNotFoundError(dashboardQuery.error)) return <OnboardingRequiredCard />;
    return (
      <p className="text-sm text-destructive">{formatApiErrorMessage(dashboardQuery.error)}</p>
    );
  }
  const data = dashboardQuery.data;
  if (!data) return null;

  const { hostel, stats, room_summaries, todays_menu, recent_updates, recent_bookings } = data;

  return (
    <>
      <VerificationBanner
        status={hostel.verification_status}
        rejectionReason={hostel.rejection_reason}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            title: "Total rooms",
            value: stats.total_rooms,
            note: "Across all listed floors",
            icon: BedDouble,
          },
          {
            title: "Total beds",
            value: stats.total_beds,
            note: "Listed bed capacity",
            icon: Users,
          },
          {
            title: "Filled beds",
            value: stats.filled_beds,
            note: "Currently occupied",
            icon: CircleCheck,
          },
          {
            title: "Available beds",
            value: stats.available_beds,
            note: "Ready for residents",
            icon: Plus,
          },
          {
            title: "Occupancy",
            value: `${stats.occupancy_percentage}%`,
            note: "Current bed occupancy",
            icon: ShieldCheck,
          },
          {
            title: "Pending enquiries",
            value: stats.pending_bookings_count,
            note: "Awaiting your response",
            icon: ArrowDownToLine,
          },
        ].map((item) => (
          <Stat key={item.title} {...item} />
        ))}
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <Panel
          title="Room & bed status"
          action={
            <Button variant="ghost" size="sm" asChild>
              <Link to="/owner/beds">
                Manage occupancy <ChevronRight className="size-4" />
              </Link>
            </Button>
          }
        >
          {room_summaries.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">
              No rooms added yet.{" "}
              <Link to="/owner/rooms" className="font-bold text-primary underline">
                Add floors and rooms
              </Link>
              .
            </div>
          ) : (
            <div className="space-y-5">
              {room_summaries.map((room) => (
                <div key={room.id}>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold">
                      Room {room.room_number}
                      <span className="ml-2 text-xs text-muted-foreground">
                        Floor {room.floor_number} · {room.sharing} sharing
                      </span>
                    </p>
                    <span className="text-xs text-muted-foreground">
                      {room.filled_beds}/{room.total_beds} beds
                    </span>
                  </div>
                  <OccupancyBar occupied={room.filled_beds} total={room.total_beds} />
                </div>
              ))}
            </div>
          )}
        </Panel>
        <div className="space-y-5">
          <Panel title="Today's food menu">
            <img
              src="/images/sri-sadan-meal.png"
              alt="Fresh Indian hostel meal"
              className="aspect-[2.4] w-full rounded-md object-cover"
            />
            {todays_menu && (todays_menu.morning || todays_menu.afternoon || todays_menu.night) ? (
              <div className="mt-3 space-y-2">
                {todays_menu.morning && (
                  <p className="text-sm font-semibold flex justify-between">
                    <span>Breakfast</span>
                    <span className="text-muted-foreground text-xs">{todays_menu.morning}</span>
                  </p>
                )}
                {todays_menu.afternoon && (
                  <p className="text-sm font-semibold flex justify-between">
                    <span>Lunch</span>
                    <span className="text-muted-foreground text-xs">{todays_menu.afternoon}</span>
                  </p>
                )}
                {todays_menu.night && (
                  <p className="text-sm font-semibold flex justify-between">
                    <span>Dinner</span>
                    <span className="text-muted-foreground text-xs">{todays_menu.night}</span>
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">
                Today's menu has not been configured yet.
              </p>
            )}
            <Button variant="link" className="mt-3 h-auto p-0" asChild>
              <Link to="/owner/food">Update menu</Link>
            </Button>
          </Panel>
          <Panel
            title="Recent updates"
            action={
              <Button size="sm" variant="outline" asChild>
                <Link to="/owner/updates">View all</Link>
              </Button>
            }
          >
            {recent_updates.length === 0 ? (
              <p className="text-sm text-muted-foreground">No updates posted yet.</p>
            ) : (
              <ul className="space-y-3">
                {recent_updates.map((update) => (
                  <li key={update.id} className="flex gap-3 text-sm">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-gold" />
                    <span className="leading-6 text-muted-foreground">{update.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
      <div className="mt-5">
        <BookingsPanel rows={recent_bookings} isLimited />
      </div>
    </>
  );
}

function ProfileDetailField({
  label,
  value,
  fullWidth = false,
}: {
  label: string;
  value: string | number;
  fullWidth?: boolean;
}) {
  return (
    <div className={`rounded-md bg-muted p-3 ${fullWidth ? "sm:col-span-2" : ""}`}>
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="mt-1 whitespace-pre-line text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

function HostelProfileView() {
  const profileQuery = useQuery({
    queryKey: ["owner", "profile"],
    queryFn: getOwnerProfile,
    retry: false,
  });

  if (profileQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />;
  }
  if (profileQuery.isError) {
    if (isHostelNotFoundError(profileQuery.error)) return <OnboardingRequiredCard />;
    return <p className="text-sm text-destructive">{formatApiErrorMessage(profileQuery.error)}</p>;
  }
  const profile = profileQuery.data;
  if (!profile) return null;

  return (
    <div className="space-y-5">
      <Panel title="Basic Information">
        <div className="grid gap-3 sm:grid-cols-2">
          <ProfileDetailField label="Hostel Name" value={profile.name} />
          <ProfileDetailField label="Contact Number" value={profile.contact_phone} />
          <ProfileDetailField
            label="Email ID"
            value={profile.contact_email || "Not provided"}
          />
          <ProfileDetailField label="Address" value={profile.address} />
          <ProfileDetailField
            label="Description"
            value={profile.description || "No description provided."}
            fullWidth
          />
        </div>
      </Panel>

      <Panel title="Building Information">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: "Total Floors", value: profile.floors_count },
            { label: "Total Rooms", value: profile.rooms_count },
            { label: "Total Beds", value: profile.total_beds },
          ].map((item) => (
            <div key={item.label} className="rounded-md bg-muted p-4">
              <p className="text-xs font-semibold text-muted-foreground">{item.label}</p>
              <p className="mt-1 text-2xl font-extrabold text-foreground">{item.value}</p>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Location Details">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <ProfileDetailField label="State" value={profile.state || "Not provided"} />
          <ProfileDetailField label="District" value={profile.district || "Not provided"} />
          <ProfileDetailField label="Pincode" value={profile.pincode || "Not provided"} />
          <ProfileDetailField label="City" value={profile.city} />
          <ProfileDetailField label="Locality" value={profile.locality} />
        </div>
      </Panel>
    </div>
  );
}

function HostelUpdateEditor() {
  const queryClient = useQueryClient();
  const profileQuery = useQuery({
    queryKey: ["owner", "profile"],
    queryFn: getOwnerProfile,
    retry: false,
  });

  const [form, setForm] = useState({
    name: "",
    owner_contact_name: "",
    contact_phone: "",
    contact_email: "",
    address: "",
    description: "",
    city: "",
    locality: "",
    state: "",
    district: "",
    pincode: "",
    accommodation_type: "Co-Living" as AccommodationType,
    starting_monthly_rent: "",
    supports_monthly_stay: true,
    supports_short_stay: false,
    has_lift: false,
  });
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [cityOtherMode, setCityOtherMode] = useState(false);
  const [areaOtherMode, setAreaOtherMode] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  const citiesQuery = useQuery({
    queryKey: ["hostel-cities", "owner"],
    queryFn: () => getHostelCities("owner"),
    staleTime: 60_000,
  });

  const knownCities = Array.from(
    new Set([
      "Hyderabad",
      "Bengaluru",
      "Pune",
      "Chennai",
      "Delhi",
      "Mumbai",
      ...(citiesQuery.data?.cities ?? []),
    ]),
  );

  const areasQuery = useQuery({
    queryKey: ["hostel-areas", "owner", form.city],
    queryFn: () => getHostelAreas(form.city, "owner"),
    enabled: Boolean(form.city.trim()),
    staleTime: 60_000,
  });
  const knownAreas = areasQuery.data?.areas ?? [];

  useEffect(() => {
    const p = profileQuery.data;
    if (!p) return;
    setForm({
      name: p.name,
      owner_contact_name: p.owner_contact_name,
      contact_phone: p.contact_phone,
      contact_email: p.contact_email,
      address: p.address,
      description: p.description,
      city: p.city,
      locality: p.locality,
      state: p.state,
      district: p.district,
      pincode: p.pincode,
      accommodation_type: p.accommodation_type,
      starting_monthly_rent: String(Math.round(Number(p.starting_monthly_rent || 0))),
      supports_monthly_stay: p.supports_monthly_stay ?? true,
      supports_short_stay: p.supports_short_stay ?? false,
      has_lift: p.has_lift,
    });
    setCityOtherMode(false);
    setAreaOtherMode(false);
  }, [profileQuery.data]);

  if (profileQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />;
  }
  if (profileQuery.isError) {
    if (isHostelNotFoundError(profileQuery.error)) return <OnboardingRequiredCard />;
    return <p className="text-sm text-destructive">{formatApiErrorMessage(profileQuery.error)}</p>;
  }
  const profile = profileQuery.data;
  if (!profile) return null;

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await updateOwnerProfile(form);
      await queryClient.invalidateQueries({ queryKey: ["owner"] });
      await queryClient.invalidateQueries({ queryKey: ["hostels"] });
      await queryClient.invalidateQueries({ queryKey: ["hostel"] });
      await queryClient.invalidateQueries({ queryKey: ["hostel-cities"] });
      await queryClient.invalidateQueries({ queryKey: ["hostel-areas"] });
      const msg = updated.reverification_triggered
        ? "Hostel details updated. Changes to key property details triggered re-verification."
        : "Hostel details saved.";
      setFeedback({ type: "success", message: msg });
      if (updated.reverification_triggered) {
        toast(msg);
      } else {
        toast.success(msg);
      }
    } catch (err) {
      const errMsg = formatApiErrorMessage(err, "Could not save hostel details.");
      setFeedback({ type: "error", message: errMsg });
      toast.error(errMsg);
    } finally {
      setSaving(false);
    }
  };

  const handleCoverUpload = async (file?: File) => {
    if (!file || uploadingCover) return;
    setUploadingCover(true);
    setFeedback(null);
    try {
      await uploadOwnerCoverImage(file);
      await queryClient.invalidateQueries({ queryKey: ["owner"] });
      await queryClient.invalidateQueries({ queryKey: ["hostels"] });
      await queryClient.invalidateQueries({ queryKey: ["hostel"] });
      setFeedback({ type: "success", message: "Cover photo updated." });
      toast.success("Cover photo updated.");
    } catch (err) {
      const errMsg = formatApiErrorMessage(err, "This photo could not be uploaded.");
      setFeedback({ type: "error", message: errMsg });
      toast.error(errMsg);
    } finally {
      setUploadingCover(false);
    }
  };

  const previewUrl =
    profile.verification_status === "approved"
      ? `/hostels/${profile.id}`
      : `/hostels/${profile.id}?preview=owner`;

  return (
    <>
      <VerificationBanner
        status={profile.verification_status}
        rejectionReason={profile.rejection_reason}
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_0.7fr]">
        <Panel title="Basic Information, Contact & Location">
          <form className="space-y-6" onSubmit={(event) => void handleSave(event)}>
            {feedback && (
              <div
                role={feedback.type === "error" ? "alert" : "status"}
                className={`rounded-md border px-4 py-3 text-sm font-semibold ${
                  feedback.type === "error"
                    ? "border-destructive/40 bg-destructive/10 text-destructive"
                    : "border-border bg-accent text-accent-foreground"
                }`}
              >
                {feedback.message}
              </div>
            )}

            <div className="space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.08em] text-muted-foreground">
                Basic Information
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-semibold">
                  Hostel name
                  <Input
                    required
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold">
                  Accommodation type
                  <select
                    className="form-control"
                    value={form.accommodation_type}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        accommodation_type: e.target.value as AccommodationType,
                      }))
                    }
                  >
                    {ACCOMMODATION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-semibold">
                  Starting monthly rent (INR)
                  <Input
                    type="number"
                    min="1"
                    required
                    value={form.starting_monthly_rent}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, starting_monthly_rent: e.target.value }))
                    }
                  />
                </label>
                <div className="grid gap-1.5 text-sm font-semibold">
                  <span>Stay durations offered</span>
                  <div className="flex flex-wrap gap-4 pt-2">
                    <label className="flex items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={form.supports_monthly_stay}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, supports_monthly_stay: e.target.checked }))
                        }
                      />
                      Monthly Stay
                    </label>
                    <label className="flex items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={form.supports_short_stay}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, supports_short_stay: e.target.checked }))
                        }
                      />
                      Short Stay
                    </label>
                  </div>
                </div>
              </div>
              <label className="grid gap-1.5 text-sm font-semibold">
                Description
                <Textarea
                  className="min-h-28"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </label>
            </div>

            <div className="space-y-4 border-t border-border pt-5">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.08em] text-muted-foreground">
                Contact Details
              </h3>
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="grid gap-1.5 text-sm font-semibold">
                  Owner contact name
                  <Input
                    required
                    value={form.owner_contact_name}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, owner_contact_name: e.target.value }))
                    }
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold">
                  Contact number
                  <Input
                    required
                    value={form.contact_phone}
                    onChange={(e) => setForm((f) => ({ ...f, contact_phone: e.target.value }))}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold">
                  Hostel contact email
                  <Input
                    type="email"
                    value={form.contact_email}
                    onChange={(e) => setForm((f) => ({ ...f, contact_email: e.target.value }))}
                  />
                </label>
              </div>
            </div>

            <div className="space-y-4 border-t border-border pt-5">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.08em] text-muted-foreground">
                Location Details
              </h3>
              <label className="grid gap-1.5 text-sm font-semibold">
                Complete address
                <Textarea
                  required
                  minLength={10}
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <label className="grid gap-1.5 text-sm font-semibold">
                    City
                    <select
                      className="form-control"
                      required={!cityOtherMode}
                      value={
                        cityOtherMode ||
                        (form.city && !knownCities.some((c) => c.toLowerCase() === form.city.toLowerCase()))
                          ? "__other__"
                          : form.city
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "__other__") {
                          setCityOtherMode(true);
                          setAreaOtherMode(true);
                          setForm((f) => ({ ...f, city: "", locality: "" }));
                        } else {
                          setCityOtherMode(false);
                          setAreaOtherMode(false);
                          setForm((f) => ({ ...f, city: val, locality: "" }));
                        }
                      }}
                    >
                      <option value="">Select city</option>
                      {knownCities.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                      <option value="__other__">Others</option>
                    </select>
                  </label>
                  {(cityOtherMode ||
                    (form.city &&
                      !knownCities.some((c) => c.toLowerCase() === form.city.toLowerCase()))) && (
                    <Input
                      required
                      placeholder="Enter city name"
                      value={form.city}
                      onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                    />
                  )}
                </div>
                <div className="grid gap-2">
                  <label className="grid gap-1.5 text-sm font-semibold">
                    Locality / area
                    <select
                      className="form-control"
                      required={!areaOtherMode}
                      value={(() => {
                        if (areaOtherMode) return "__other__";
                        const matched = knownAreas.find(
                          (a) => a.toLowerCase() === form.locality.trim().toLowerCase(),
                        );
                        if (matched) return matched;
                        if (form.locality && areasQuery.isFetched) return "__other__";
                        return "";
                      })()}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "__other__") {
                          setAreaOtherMode(true);
                          setForm((f) => ({ ...f, locality: "" }));
                        } else {
                          setAreaOtherMode(false);
                          setForm((f) => ({ ...f, locality: val }));
                        }
                      }}
                    >
                      <option value="">Select area / locality</option>
                      {knownAreas.map((area) => (
                        <option key={area} value={area}>
                          {area}
                        </option>
                      ))}
                      <option value="__other__">Others</option>
                    </select>
                  </label>
                  {(areaOtherMode ||
                    (areasQuery.isFetched &&
                      Boolean(
                        form.locality &&
                          !knownAreas.some(
                            (a) => a.toLowerCase() === form.locality.trim().toLowerCase(),
                          ),
                      ))) && (
                    <Input
                      required
                      placeholder="Enter custom area / locality"
                      value={form.locality}
                      onChange={(e) => setForm((f) => ({ ...f, locality: e.target.value }))}
                    />
                  )}
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="grid gap-1.5 text-sm font-semibold">
                  State
                  <Input
                    value={form.state}
                    onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold">
                  District
                  <Input
                    value={form.district}
                    onChange={(e) => setForm((f) => ({ ...f, district: e.target.value }))}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold">
                  Pincode
                  <Input
                    value={form.pincode}
                    onChange={(e) => setForm((f) => ({ ...f, pincode: e.target.value }))}
                  />
                </label>
              </div>
            </div>

            <div className="space-y-4 border-t border-border pt-5">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.08em] text-muted-foreground">
                Building & Cover Photo
              </h3>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={form.has_lift}
                  onChange={(e) => setForm((f) => ({ ...f, has_lift: e.target.checked }))}
                />
                Lift / elevator available
              </label>
              <label className="grid gap-1.5 text-sm font-semibold">
                Change cover photo
                <Input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingCover}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    void handleCoverUpload(file);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button type="submit" variant="secondary" disabled={saving}>
                {saving ? "Saving..." : "Save hostel details"}
              </Button>
              <Button type="button" variant="outline" asChild>
                <a href={previewUrl}>Preview public page</a>
              </Button>
            </div>
          </form>
        </Panel>
        <div className="space-y-5">
          <Panel title="Public cover photo">
            <img
              key={profile.cover_image || "default"}
              src={profile.cover_image || "/images/sri-sadan-building.png"}
              alt={`${profile.name} cover`}
              className="aspect-[1.45] w-full rounded-md object-cover"
              onError={(event) => {
                if (!event.currentTarget.dataset["fallbackApplied"]) {
                  event.currentTarget.dataset["fallbackApplied"] = "1";
                  event.currentTarget.src = "/images/sri-sadan-building.png";
                }
              }}
            />
            <p className="mt-3 text-xs text-muted-foreground">
              Use a bright, clear JPEG, PNG, or WebP photo up to 5 MB.
            </p>
          </Panel>
          <Panel title="Building Information">
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Total Floors", value: profile.floors_count },
                { label: "Total Rooms", value: profile.rooms_count },
                { label: "Total Beds", value: profile.total_beds },
              ].map((item) => (
                <div key={item.label} className="rounded-md bg-muted p-3">
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                  <p className="mt-1 text-xl font-extrabold">{item.value}</p>
                </div>
              ))}
            </div>
            <Link to="/owner/rooms" className="mt-4 inline-block text-sm font-bold text-primary">
              Open full Rooms & Floors page <ChevronRight className="inline size-4" />
            </Link>
          </Panel>
        </div>
      </div>
    </>
  );
}

function RoomsManager() {
  const queryClient = useQueryClient();
  const [floorFilter, setFloorFilter] = useState("All floors");
  const [showAddRoom, setShowAddRoom] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingRent, setEditingRent] = useState("");
  const [editingDailyRent, setEditingDailyRent] = useState("");
  const [editingSupportsShort, setEditingSupportsShort] = useState(false);
  const [busy, setBusy] = useState(false);

  const [newRoom, setNewRoom] = useState({
    floor_id: "",
    room_number: "",
    sharing: "4",
    total_beds: "4",
    monthly_rent: "",
    daily_rent: "",
    supports_monthly_stay: true,
    supports_short_stay: false,
    features: "Study desk, Personal storage, Fan",
  });

  const floorsQuery = useQuery({
    queryKey: ["owner", "floors"],
    queryFn: listOwnerFloors,
    retry: false,
  });
  const roomsQuery = useQuery({
    queryKey: ["owner", "rooms"],
    queryFn: () => listOwnerRooms(),
    retry: false,
  });

  if (floorsQuery.isLoading || roomsQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />;
  }
  if (floorsQuery.isError && isHostelNotFoundError(floorsQuery.error)) {
    return <OnboardingRequiredCard />;
  }

  const floors = floorsQuery.data?.results ?? [];
  const rooms = roomsQuery.data?.results ?? [];
  const bedTotal = rooms.reduce((sum, room) => sum + room.total_beds, 0);
  const occupied = rooms.reduce((sum, room) => sum + room.filled_beds, 0);
  const shownRooms = rooms.filter(
    (room) => floorFilter === "All floors" || room.floor_number === Number(floorFilter),
  );

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ["owner"] });
    await queryClient.invalidateQueries({ queryKey: ["hostels"] });
  };

  const handleAddFloor = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const nextNum = Math.max(0, ...floors.map((f) => f.number)) + 1;
      const created = await createOwnerFloor({ number: nextNum, label: `Floor ${nextNum}` });
      await invalidateAll();
      if (!newRoom.floor_id) setNewRoom((r) => ({ ...r, floor_id: created.id }));
      toast.success(`Floor ${created.number} added.`);
    } catch (err) {
      toast.error(formatApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteFloor = async (floorId: string, floorNumber: number) => {
    if (busy) return;
    setBusy(true);
    try {
      await deleteOwnerFloor(floorId);
      await invalidateAll();
      toast.success(`Floor ${floorNumber} removed.`);
    } catch (err) {
      toast.error(formatApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRoom = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const floorId = newRoom.floor_id || floors[0]?.id;
    if (!floorId) {
      toast.error("Please add a floor before creating a room.");
      return;
    }
    setBusy(true);
    try {
      const created = await createOwnerRoom({
        floor_id: floorId,
        room_number: newRoom.room_number.trim(),
        sharing: Number(newRoom.sharing),
        total_beds: Number(newRoom.total_beds),
        filled_beds: 0,
        monthly_rent: newRoom.monthly_rent,
        daily_rent: newRoom.supports_short_stay && newRoom.daily_rent ? newRoom.daily_rent : null,
        supports_monthly_stay: newRoom.supports_monthly_stay,
        supports_short_stay: newRoom.supports_short_stay,
        features: newRoom.features
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      await invalidateAll();
      setShowAddRoom(false);
      setNewRoom({
        floor_id: floorId,
        room_number: "",
        sharing: "4",
        total_beds: "4",
        monthly_rent: "",
        daily_rent: "",
        supports_monthly_stay: true,
        supports_short_stay: false,
        features: "Study desk, Personal storage, Fan",
      });
      toast.success(`Room ${created.room_number} added.`);
    } catch (err) {
      toast.error(formatApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRent = async (roomId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await updateOwnerRoom(roomId, {
        monthly_rent: editingRent,
        supports_short_stay: editingSupportsShort,
        daily_rent: editingSupportsShort && editingDailyRent ? editingDailyRent : null,
      });
      await invalidateAll();
      setEditingId(null);
      toast.success("Room pricing updated.");
    } catch (err) {
      toast.error(formatApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRoom = async (roomId: string, roomNumber: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await deleteOwnerRoom(roomId);
      await invalidateAll();
      toast.success(`Room ${roomNumber} removed.`);
    } catch (err) {
      toast.error(formatApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          { label: "Floors", value: floors.length },
          { label: "Rooms", value: rooms.length },
          { label: "Beds", value: bedTotal },
          { label: "Filled", value: occupied },
          { label: "Available", value: bedTotal - occupied },
        ].map((item) => (
          <div key={item.label} className="rounded-lg border border-border bg-card p-4">
            <p className="text-xs font-semibold text-muted-foreground">{item.label}</p>
            <p className="mt-2 text-2xl font-extrabold">{item.value}</p>
          </div>
        ))}
      </div>

      <Panel
        title="Room inventory"
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void handleAddFloor()}
            >
              <Plus className="size-4" />
              Add floor
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                if (!newRoom.floor_id && floors[0]) {
                  setNewRoom((r) => ({ ...r, floor_id: floors[0]?.id ?? "" }));
                }
                setShowAddRoom((v) => !v);
              }}
            >
              <Plus className="size-4" />
              Add room
            </Button>
          </div>
        }
      >
        {showAddRoom && (
          <form
            className="mb-6 space-y-4 rounded-md border border-border bg-page-tint p-4"
            onSubmit={(event) => void handleCreateRoom(event)}
          >
            <h3 className="text-sm font-bold">New room details</h3>
            {floors.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Please click “Add floor” above before adding your first room.
              </p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <label className="grid gap-1 text-xs font-semibold">
                    Floor
                    <select
                      className="form-control"
                      value={newRoom.floor_id || floors[0]?.id || ""}
                      onChange={(e) => setNewRoom((r) => ({ ...r, floor_id: e.target.value }))}
                    >
                      {floors.map((f) => (
                        <option key={f.id} value={f.id}>
                          Floor {f.number}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs font-semibold">
                    Room number
                    <Input
                      required
                      placeholder="e.g. 101"
                      value={newRoom.room_number}
                      onChange={(e) => setNewRoom((r) => ({ ...r, room_number: e.target.value }))}
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-semibold">
                    Sharing capacity
                    <Input
                      type="number"
                      min="1"
                      max="20"
                      required
                      value={newRoom.sharing}
                      onChange={(e) =>
                        setNewRoom((r) => ({
                          ...r,
                          sharing: e.target.value,
                          total_beds: e.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-semibold">
                    Total beds
                    <Input
                      type="number"
                      min="1"
                      max="20"
                      required
                      value={newRoom.total_beds}
                      onChange={(e) => setNewRoom((r) => ({ ...r, total_beds: e.target.value }))}
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-semibold">
                    Monthly rent (INR)
                    <Input
                      type="number"
                      min="1"
                      required
                      placeholder="e.g. 11200"
                      value={newRoom.monthly_rent}
                      onChange={(e) => setNewRoom((r) => ({ ...r, monthly_rent: e.target.value }))}
                    />
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
                  <label className="flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={newRoom.supports_monthly_stay}
                      onChange={(e) =>
                        setNewRoom((r) => ({ ...r, supports_monthly_stay: e.target.checked }))
                      }
                    />
                    Available for Monthly Stay
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={newRoom.supports_short_stay}
                      onChange={(e) =>
                        setNewRoom((r) => ({ ...r, supports_short_stay: e.target.checked }))
                      }
                    />
                    Available for Short Stay
                  </label>
                  {newRoom.supports_short_stay && (
                    <label className="grid gap-1 text-xs font-semibold">
                      Daily rent (INR / day)
                      <Input
                        type="number"
                        min="1"
                        required
                        placeholder="e.g. 1000"
                        value={newRoom.daily_rent}
                        onChange={(e) => setNewRoom((r) => ({ ...r, daily_rent: e.target.value }))}
                      />
                    </label>
                  )}
                </div>
                <label className="grid gap-1 text-xs font-semibold">
                  Features (comma-separated)
                  <Input
                    value={newRoom.features}
                    onChange={(e) => setNewRoom((r) => ({ ...r, features: e.target.value }))}
                    placeholder="Attached bath, Study desk, Balcony"
                  />
                </label>
                <div className="flex gap-2">
                  <Button type="submit" size="sm" variant="secondary" disabled={busy}>
                    Save room
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowAddRoom(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </>
            )}
          </form>
        )}

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Manage room capacity and monthly rent by floor.
          </p>
          <select
            className="form-control w-auto min-w-36"
            value={floorFilter}
            onChange={(event) => setFloorFilter(event.target.value)}
          >
            <option>All floors</option>
            {floors.map((item) => (
              <option key={item.id} value={item.number}>
                Floor {item.number}
              </option>
            ))}
          </select>
        </div>

        <div className="dashboard-scrollbar overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase text-muted-foreground">
                <th className="py-3 pr-4">Room</th>
                <th className="py-3 pr-4">Sharing</th>
                <th className="py-3 pr-4">Beds</th>
                <th className="py-3 pr-4">Filled</th>
                <th className="py-3 pr-4">Available</th>
                <th className="py-3 pr-4">Monthly rent</th>
                <th className="py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {shownRooms.map((room) => (
                <tr key={room.id} className="border-b border-border last:border-0">
                  <td className="py-4 pr-4 font-bold">
                    {room.room_number}
                    <span className="ml-1 text-xs font-normal text-muted-foreground">
                      · Floor {room.floor_number}
                    </span>
                  </td>
                  <td className="py-4 pr-4">{room.sharing} sharing</td>
                  <td className="py-4 pr-4">{room.total_beds}</td>
                  <td className="py-4 pr-4">{room.filled_beds}</td>
                  <td className="py-4 pr-4">{room.available_beds}</td>
                  <td className="py-4 pr-4">
                    {editingId === room.id ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            min="1"
                            aria-label="Monthly rent"
                            value={editingRent}
                            onChange={(event) => setEditingRent(event.target.value)}
                            className="w-28"
                          />
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => void handleSaveRent(room.id)}
                          >
                            Save
                          </Button>
                        </div>
                        <label className="flex items-center gap-1.5 text-xs font-medium">
                          <input
                            type="checkbox"
                            className="size-3.5 accent-primary"
                            checked={editingSupportsShort}
                            onChange={(event) => setEditingSupportsShort(event.target.checked)}
                          />
                          Short stay
                        </label>
                        {editingSupportsShort && (
                          <Input
                            type="number"
                            min="1"
                            aria-label="Daily rent"
                            placeholder="Daily INR"
                            value={editingDailyRent}
                            onChange={(event) => setEditingDailyRent(event.target.value)}
                            className="w-28"
                          />
                        )}
                      </div>
                    ) : (
                      <div>
                        <span>{formatINR(room.monthly_rent)}/mo</span>
                        {room.supports_short_stay && room.daily_rent && (
                          <span className="block text-xs text-muted-foreground">
                            {formatINR(room.daily_rent)}/day
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="py-4">
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingId(room.id);
                          setEditingRent(String(Math.round(Number(room.monthly_rent))));
                          setEditingSupportsShort(Boolean(room.supports_short_stay));
                          setEditingDailyRent(
                            room.daily_rent ? String(Math.round(Number(room.daily_rent))) : "",
                          );
                        }}
                      >
                        Edit
                      </Button>
                      {room.filled_beds === 0 && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Remove room ${room.room_number}`}
                          disabled={busy}
                          onClick={() => void handleDeleteRoom(room.id, room.room_number)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {shownRooms.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">No rooms listed yet.</p>
          )}
        </div>

        {floors.some((f) => f.room_count === 0) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
            <span className="text-xs text-muted-foreground">Empty floors:</span>
            {floors
              .filter((f) => f.room_count === 0)
              .map((f) => (
                <Button
                  key={f.id}
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleDeleteFloor(f.id, f.number)}
                >
                  Remove Floor {f.number}
                </Button>
              ))}
          </div>
        )}

        <p className="mt-4 text-xs text-muted-foreground">
          Occupancy: {bedTotal ? Math.round((occupied / bedTotal) * 100) : 0}% of listed beds
          filled.
        </p>
      </Panel>
    </div>
  );
}

function BedsManager() {
  const queryClient = useQueryClient();
  const [floorFilter, setFloorFilter] = useState("All floors");
  const [updatingRoomId, setUpdatingRoomId] = useState<string | null>(null);

  const floorsQuery = useQuery({
    queryKey: ["owner", "floors"],
    queryFn: listOwnerFloors,
    retry: false,
  });
  const roomsQuery = useQuery({
    queryKey: ["owner", "rooms"],
    queryFn: () => listOwnerRooms(),
    retry: false,
  });

  if (floorsQuery.isLoading || roomsQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />;
  }
  if (floorsQuery.isError && isHostelNotFoundError(floorsQuery.error)) {
    return <OnboardingRequiredCard />;
  }

  const floors = floorsQuery.data?.results ?? [];
  const allRooms = roomsQuery.data?.results ?? [];
  const total = allRooms.reduce((sum, room) => sum + room.total_beds, 0);
  const occupied = allRooms.reduce((sum, room) => sum + room.filled_beds, 0);
  const rooms = allRooms.filter(
    (room) => floorFilter === "All floors" || room.floor_number === Number(floorFilter),
  );

  const adjust = async (roomId: string, delta: number) => {
    if (updatingRoomId) return;
    setUpdatingRoomId(roomId);
    try {
      await updateOwnerRoomOccupancy(roomId, delta);
      await queryClient.invalidateQueries({ queryKey: ["owner"] });
      await queryClient.invalidateQueries({ queryKey: ["hostels"] });
    } catch (err) {
      toast.error(formatApiErrorMessage(err, "Could not update bed occupancy."));
    } finally {
      setUpdatingRoomId(null);
    }
  };

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat title="Total beds" value={total} note="Room capacity" icon={BedDouble} />
        <Stat title="Filled beds" value={occupied} note="Currently occupied" icon={Users} />
        <Stat
          title="Available beds"
          value={total - occupied}
          note="Open for enquiries"
          icon={Plus}
        />
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Adjust resident counts to keep availability accurate.
        </p>
        <select
          className="form-control w-auto min-w-36"
          value={floorFilter}
          onChange={(event) => setFloorFilter(event.target.value)}
        >
          <option>All floors</option>
          {floors.map((item) => (
            <option key={item.id} value={item.number}>
              Floor {item.number}
            </option>
          ))}
        </select>
      </div>
      {rooms.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          No rooms available. Add rooms in{" "}
          <Link to="/owner/rooms" className="font-bold text-primary underline">
            Rooms & Floors
          </Link>
          .
        </div>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rooms.map((room) => {
            const free = room.available_beds;
            const full = free === 0;
            const busy = updatingRoomId === room.id;
            return (
              <article key={room.id} className="rounded-lg border border-border bg-card p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-extrabold">Room {room.room_number}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Floor {room.floor_number} · {room.sharing} sharing
                    </p>
                  </div>
                  <span
                    className={`rounded-sm px-2.5 py-1 text-xs font-bold ${full ? "bg-muted text-muted-foreground" : "bg-accent text-accent-foreground"}`}
                  >
                    {full ? "Full" : "Available"}
                  </span>
                </div>
                <div className="mt-5 flex items-center justify-between">
                  <p className="text-sm">
                    Beds occupied{" "}
                    <strong>
                      {room.filled_beds} / {room.total_beds}
                    </strong>
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`Decrease occupied beds in room ${room.room_number}`}
                      disabled={busy || room.filled_beds === 0}
                      onClick={() => void adjust(room.id, -1)}
                    >
                      <Minus />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`Increase occupied beds in room ${room.room_number}`}
                      disabled={busy || room.filled_beds === room.total_beds}
                      onClick={() => void adjust(room.id, 1)}
                    >
                      <Plus />
                    </Button>
                  </div>
                </div>
                <div className="mt-4">
                  <OccupancyBar occupied={room.filled_beds} total={room.total_beds} />
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  {free} {free === 1 ? "bed" : "beds"} available
                </p>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

function FacilitiesManager() {
  const queryClient = useQueryClient();
  const facQuery = useQuery({
    queryKey: ["owner", "facilities"],
    queryFn: getOwnerFacilities,
    retry: false,
  });
  const profileQuery = useQuery({
    queryKey: ["owner", "profile"],
    queryFn: getOwnerProfile,
    retry: false,
  });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  useEffect(() => {
    if (facQuery.data) {
      setSelectedIds(Array.from(new Set(facQuery.data.selected_ids)));
    }
  }, [facQuery.data]);

  if (facQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />;
  }
  if (facQuery.isError && isHostelNotFoundError(facQuery.error)) {
    return <OnboardingRequiredCard />;
  }
  if (facQuery.isError) {
    return <p className="text-sm text-destructive">{formatApiErrorMessage(facQuery.error)}</p>;
  }

  const catalog = facQuery.data?.catalog ?? [];
  const serverIds = Array.from(new Set(facQuery.data?.selected_ids ?? []));
  const selectedFacilities = catalog.filter((c) => selectedIds.includes(c.id));
  const hasChanges =
    selectedIds.length !== serverIds.length ||
    selectedIds.some((id) => !serverIds.includes(id));

  const toggle = (id: string, checked: boolean) => {
    setFeedback(null);
    setSelectedIds((prev) =>
      checked ? Array.from(new Set([...prev, id])) : prev.filter((item) => item !== id),
    );
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const uniqueIds = Array.from(new Set(selectedIds));
      await updateOwnerFacilities(uniqueIds);
      await queryClient.invalidateQueries({ queryKey: ["owner"] });
      await queryClient.invalidateQueries({ queryKey: ["hostels"] });
      await queryClient.invalidateQueries({ queryKey: ["hostel"] });
      setFeedback({ type: "success", message: "Facilities saved." });
      toast.success("Facilities saved.");
    } catch (err) {
      const msg = formatApiErrorMessage(err, "Could not save facilities.");
      setFeedback({ type: "error", message: msg });
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const profile = profileQuery.data;
  const previewHref = profile
    ? profile.verification_status === "approved"
      ? `/hostels/${profile.id}`
      : `/hostels/${profile.id}?preview=owner`
    : null;

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_0.65fr]">
      <Panel
        title="Property facilities"
        action={
          catalog.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-sm bg-muted px-2.5 py-1 text-xs font-bold text-foreground">
                {selectedFacilities.length} of {catalog.length} enabled
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={saving || selectedFacilities.length === catalog.length}
                onClick={() => {
                  setFeedback(null);
                  setSelectedIds(catalog.map((c) => c.id));
                }}
              >
                Enable all
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={saving || selectedFacilities.length === 0}
                onClick={() => {
                  setFeedback(null);
                  setSelectedIds([]);
                }}
              >
                Clear all
              </Button>
            </div>
          ) : undefined
        }
      >
        {feedback && (
          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={`mb-4 rounded-md border px-4 py-3 text-sm font-semibold ${
              feedback.type === "error"
                ? "border-destructive/40 bg-destructive/10 text-destructive"
                : "border-border bg-accent text-accent-foreground"
            }`}
          >
            {feedback.message}
          </div>
        )}

        {catalog.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            No supported facilities catalog is currently available from the server.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {catalog.map((item) => {
              const Icon = getFacilityIcon(item.icon);
              const enabled = selectedIds.includes(item.id);
              const displayTitle = normalizeFacilityTitle(item.title);
              return (
                <label
                  key={item.id}
                  className={`flex h-full cursor-pointer flex-col justify-between gap-3 rounded-lg border p-4 transition-colors ${
                    enabled
                      ? "border-primary/50 bg-page-tint shadow-soft"
                      : "border-border bg-card opacity-85 hover:bg-muted/50 hover:opacity-100"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={`grid size-10 shrink-0 place-items-center rounded-md ${
                        enabled
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-[11px] font-bold ${
                          enabled
                            ? "bg-accent text-accent-foreground"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {enabled && <Check className="size-3" aria-hidden="true" />}
                        {enabled ? "Enabled" : "Disabled"}
                      </span>
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={enabled}
                        onChange={(event) => toggle(item.id, event.target.checked)}
                      />
                    </div>
                  </div>
                  <div>
                    <span className="block text-sm font-bold text-foreground">{displayTitle}</span>
                    <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                      {item.description}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            disabled={saving || catalog.length === 0}
            onClick={() => void handleSave()}
          >
            {saving ? "Saving..." : "Save facilities"}
          </Button>
          {hasChanges && (
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => {
                setSelectedIds(serverIds);
                setFeedback(null);
              }}
            >
              Reset changes
            </Button>
          )}
        </div>
      </Panel>
      <Panel title="Public listing preview">
        <div className="rounded-md border border-border bg-page-tint p-4">
          <p className="text-sm font-bold text-foreground">{profile?.name ?? "Your hostel"}</p>
          <p className="mt-1 text-xs text-muted-foreground">{profile?.address ?? ""}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {selectedFacilities.length === 0 ? (
              <span className="text-xs text-muted-foreground">No facilities selected yet.</span>
            ) : (
              selectedFacilities.map((item) => {
                const Icon = getFacilityIcon(item.icon);
                return (
                  <span
                    key={item.id}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-card px-2.5 py-1 text-xs font-semibold text-foreground"
                  >
                    <Icon className="size-3.5 text-primary" aria-hidden="true" />
                    {normalizeFacilityTitle(item.title)}
                  </span>
                );
              })
            )}
          </div>
        </div>
        <p className="mt-4 text-xs leading-5 text-muted-foreground">
          Only enabled facilities appear on your public hostel listing and verified search cards.
        </p>
        {previewHref && (
          <Button variant="outline" size="sm" className="mt-4" asChild>
            <a href={previewHref}>Preview public page</a>
          </Button>
        )}
      </Panel>
    </div>
  );
}

function FoodManager() {
  const queryClient = useQueryClient();
  const menuQuery = useQuery({
    queryKey: ["owner", "food-menu"],
    queryFn: getOwnerFoodMenu,
    retry: false,
  });

  const [foodNote, setFoodNote] = useState("");
  const [mealTimings, setMealTimings] = useState({
    morning: "7:30–9:00",
    afternoon: "12:30–2:00",
    night: "7:30–9:00",
  });
  const [menu, setMenu] = useState<FoodMenuDayDto[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (menuQuery.data) {
      setFoodNote(menuQuery.data.food_note);
      setMealTimings({
        morning: menuQuery.data.meal_timings?.morning ?? "7:30–9:00",
        afternoon: menuQuery.data.meal_timings?.afternoon ?? "12:30–2:00",
        night: menuQuery.data.meal_timings?.night ?? "7:30–9:00",
      });
      setMenu(menuQuery.data.menu);
    }
  }, [menuQuery.data]);

  if (menuQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />;
  }
  if (menuQuery.isError && isHostelNotFoundError(menuQuery.error)) {
    return <OnboardingRequiredCard />;
  }

  const updateDayField = (
    dayIndex: number,
    field: "morning" | "afternoon" | "night",
    value: string,
  ) => {
    setMenu((prev) =>
      prev.map((row) => (row.day_of_week === dayIndex ? { ...row, [field]: value } : row)),
    );
  };

  const clearDay = (dayIndex: number) => {
    setMenu((prev) =>
      prev.map((row) =>
        row.day_of_week === dayIndex ? { ...row, morning: "", afternoon: "", night: "" } : row,
      ),
    );
  };

  const hasMeals = (day: FoodMenuDayDto) =>
    Boolean(day.morning || day.afternoon || day.night);

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await updateOwnerFoodMenu({
        food_note: foodNote,
        meal_timings: mealTimings,
        menu: menu.map(({ day_of_week, morning, afternoon, night }) => ({
          day_of_week,
          morning,
          afternoon,
          night,
        })),
      });
      await queryClient.invalidateQueries({ queryKey: ["owner"] });
      await queryClient.invalidateQueries({ queryKey: ["hostel", "food-menu"] });
      toast.success("Weekly food menu saved.");
    } catch (err) {
      toast.error(formatApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="grid gap-5 xl:grid-cols-[0.7fr_1.3fr]"
      onSubmit={(event) => void handleSave(event)}
    >
      <Panel title="Meal information">
        <div className="space-y-4">
          <label className="grid gap-1.5 text-sm font-semibold">
            Resident-facing note
            <Textarea
              className="min-h-28"
              value={foodNote}
              onChange={(e) => setFoodNote(e.target.value)}
              placeholder="Share dietary options or meal schedule notes"
            />
          </label>
          <div className="space-y-3 rounded-md bg-accent/60 p-4">
            <strong className="text-sm text-accent-foreground">Serving times</strong>
            <div className="grid gap-2">
              <label className="grid gap-1 text-xs font-semibold">
                Morning
                <Input
                  value={mealTimings.morning}
                  onChange={(e) => setMealTimings((t) => ({ ...t, morning: e.target.value }))}
                />
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Afternoon
                <Input
                  value={mealTimings.afternoon}
                  onChange={(e) => setMealTimings((t) => ({ ...t, afternoon: e.target.value }))}
                />
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Night
                <Input
                  value={mealTimings.night}
                  onChange={(e) => setMealTimings((t) => ({ ...t, night: e.target.value }))}
                />
              </label>
            </div>
          </div>
          <Button type="submit" variant="secondary" disabled={saving}>
            {saving ? "Saving..." : "Save food details"}
          </Button>
        </div>
      </Panel>
      <Panel title="Weekly menu (Monday – Sunday)">
        <div className="space-y-4">
          {menu.map((day) => (
            <div
              key={day.day_of_week}
              className="grid gap-3 border-b border-border pb-4 last:border-0"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold">{day.day}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => clearDay(day.day_of_week)}
                  disabled={!hasMeals(day)}
                >
                  <Trash2 className="size-4" /> Clear day
                </Button>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                  Morning
                  <Input
                    value={day.morning}
                    onChange={(e) => updateDayField(day.day_of_week, "morning", e.target.value)}
                    placeholder="Breakfast"
                  />
                </label>
                <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                  Afternoon
                  <Input
                    value={day.afternoon}
                    onChange={(e) => updateDayField(day.day_of_week, "afternoon", e.target.value)}
                    placeholder="Lunch"
                  />
                </label>
                <label className="grid gap-1 text-xs font-semibold text-muted-foreground">
                  Night
                  <Input
                    value={day.night}
                    onChange={(e) => updateDayField(day.day_of_week, "night", e.target.value)}
                    placeholder="Dinner"
                  />
                </label>
              </div>
              {!hasMeals(day) && (
                <p className="text-xs text-muted-foreground">
                  No meals configured for this day.
                </p>
              )}
            </div>
          ))}
        </div>
      </Panel>
    </form>
  );
}

const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function PhotosManager() {
  const queryClient = useQueryClient();
  const photosQuery = useQuery({
    queryKey: ["owner", "photos"],
    queryFn: listOwnerPhotos,
    retry: false,
  });
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<PhotoCategory>("Hostel Building");
  const [activeCategory, setActiveCategory] = useState<"All" | PhotoCategory>("All");
  const [uploading, setUploading] = useState(false);
  const [uploadPreview, setUploadPreview] = useState<{
    url: string;
    title: string;
    category: PhotoCategory;
  } | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<HostelPhotoDto | null>(null);
  const [photoToDelete, setPhotoToDelete] = useState<HostelPhotoDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!previewPhoto) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPreviewPhoto(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewPhoto]);

  if (photosQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />;
  }
  if (photosQuery.isError && isHostelNotFoundError(photosQuery.error)) {
    return <OnboardingRequiredCard />;
  }
  if (photosQuery.isError) {
    return <p className="text-sm text-destructive">{formatApiErrorMessage(photosQuery.error)}</p>;
  }

  const photos = photosQuery.data?.results ?? [];
  const categoryOptions = GALLERY_CATEGORIES.filter((c): c is PhotoCategory => c !== "All");
  const categoryCounts = photos.reduce<Record<string, number>>((acc, item) => {
    const normalized = normalizePhotoCategory(item.category);
    acc[normalized] = (acc[normalized] ?? 0) + 1;
    return acc;
  }, {});
  const visiblePhotos = photos.filter(
    (item) => activeCategory === "All" || normalizePhotoCategory(item.category) === activeCategory,
  );

  const previewIndex = previewPhoto
    ? visiblePhotos.findIndex((item) => item.id === previewPhoto.id)
    : -1;

  const invalidatePhotoQueries = async () => {
    await queryClient.invalidateQueries({ queryKey: ["owner", "photos"] });
    await queryClient.invalidateQueries({ queryKey: ["owner", "preview"] });
    await queryClient.invalidateQueries({ queryKey: ["owner", "profile"] });
    await queryClient.invalidateQueries({ queryKey: ["hostel", "photos"] });
    await queryClient.invalidateQueries({ queryKey: ["hostels"] });
  };

  const handleUpload = async (file?: File) => {
    if (!file || uploading) return;
    if (file.type && !ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      toast.error("Please select a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
      toast.error("Image file size must not exceed 5 MB.");
      return;
    }

    const resolvedTitle = title.trim() || file.name.replace(/\.[^/.]+$/, "") || category;
    const objectUrl =
      typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : "";
    if (objectUrl) {
      setUploadPreview({ url: objectUrl, title: resolvedTitle, category });
    }

    setUploading(true);
    try {
      await uploadOwnerPhoto({ title: resolvedTitle, category, image: file });
      setTitle("");
      await invalidatePhotoQueries();
      toast.success("Photo uploaded to your gallery.");
    } catch (err) {
      toast.error(formatApiErrorMessage(err, "This photo could not be uploaded."));
    } finally {
      if (objectUrl && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(objectUrl);
      }
      setUploadPreview(null);
      setUploading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!photoToDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteOwnerPhoto(photoToDelete.id);
      if (previewPhoto?.id === photoToDelete.id) {
        setPreviewPhoto(null);
      }
      setPhotoToDelete(null);
      await invalidatePhotoQueries();
      toast.success("Photo removed.");
    } catch (err) {
      toast.error(formatApiErrorMessage(err, "Could not remove photo."));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Panel
      title="Listing gallery"
      action={
        <span className="rounded-sm bg-muted px-2.5 py-1 text-xs font-bold text-foreground">
          {photos.length} {photos.length === 1 ? "photo" : "photos"}
        </span>
      }
    >
      <div className="mb-5 grid gap-3 rounded-md border border-border bg-page-tint p-4 sm:grid-cols-[1fr_220px_auto] sm:items-end">
        <label className="grid gap-1 text-xs font-semibold">
          Photo title
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Sunlit twin room"
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold">
          Category
          <select
            className="form-control"
            value={category}
            onChange={(e) => setCategory(e.target.value as PhotoCategory)}
          >
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-flex h-[2.85rem] cursor-pointer items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90">
          <Upload className="size-4" aria-hidden="true" />
          {uploading ? "Uploading..." : "Upload photo"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={uploading}
            className="sr-only"
            onChange={(event) => {
              void handleUpload(event.target.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
        </label>
      </div>

      <div
        className="mb-5 flex flex-wrap gap-2 border-b border-border pb-4"
        role="tablist"
        aria-label="Filter hostel photos by category"
      >
        {GALLERY_CATEGORIES.map((item) => {
          const count = item === "All" ? photos.length : (categoryCounts[item] ?? 0);
          const selected = activeCategory === item;
          return (
            <Button
              key={item}
              type="button"
              size="sm"
              role="tab"
              aria-selected={selected}
              variant={selected ? "default" : "outline"}
              onClick={() => {
                setActiveCategory(item);
                if (item !== "All") {
                  setCategory(item);
                }
              }}
            >
              <span>{item}</span>
              <span
                className={`ml-1.5 rounded-sm px-1.5 py-0.5 text-[11px] font-bold ${
                  selected
                    ? "bg-primary-foreground/15 text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {count}
              </span>
            </Button>
          );
        })}
      </div>

      {uploadPreview && (
        <div className="mb-5 rounded-md border border-primary/40 bg-page-tint p-3">
          <div className="flex items-center gap-3">
            <img
              src={uploadPreview.url}
              alt={uploadPreview.title}
              className="size-16 shrink-0 rounded-md object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-foreground">
                Uploading “{uploadPreview.title}”
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{uploadPreview.category}</p>
            </div>
          </div>
        </div>
      )}

      {photos.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-card px-6 py-12 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-muted text-muted-foreground">
            <ImageIcon className="size-6" aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-base font-bold text-foreground">No hostel photos uploaded yet</h3>
          <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-muted-foreground">
            Upload real photographs of your Hostel Building, Rooms, Dining Area, Washrooms, and
            common spaces (JPEG, PNG, or WebP up to 5 MB).
          </p>
        </div>
      ) : visiblePhotos.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-card px-6 py-10 text-center">
          <p className="text-sm font-bold text-foreground">No photos in {activeCategory} yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Use the upload bar above to add a photograph to {activeCategory}, or view all uploaded
            photos.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => setActiveCategory("All")}
          >
            Show all photos
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visiblePhotos.map((photo) => {
            const displayCategory = normalizePhotoCategory(photo.category);
            const brokenKey = `${photo.id}:${photo.image}`;
            const isBroken = Boolean(brokenIds[brokenKey]);
            return (
              <article
                key={photo.id}
                className="group flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-soft"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
                  {isBroken ? (
                    <div className="flex size-full flex-col items-center justify-center gap-2 p-4 text-center text-xs text-muted-foreground">
                      <ImageIcon className="size-7" aria-hidden="true" />
                      <span>Preview unavailable</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="block size-full cursor-pointer p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                      aria-label={`Preview photo ${photo.title}`}
                      onClick={() => setPreviewPhoto(photo)}
                    >
                      <img
                        src={photo.image}
                        alt={photo.title}
                        className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        onError={() =>
                          setBrokenIds((prev) => ({
                            ...prev,
                            [brokenKey]: true,
                          }))
                        }
                      />
                    </button>
                  )}
                  <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-sm bg-background/95 px-2 py-0.5 text-[11px] font-bold text-foreground shadow-xs">
                    {displayCategory}
                  </span>
                  <div className="absolute right-2.5 top-2.5 flex gap-1.5">
                    {!isBroken && (
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-8 bg-background/95"
                        aria-label={`Expand photo ${photo.title}`}
                        onClick={() => setPreviewPhoto(photo)}
                      >
                        <Expand className="size-3.5" />
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="size-8 bg-background/95"
                      aria-label={`Remove photo ${photo.title}`}
                      onClick={() => setPhotoToDelete(photo)}
                    >
                      <Trash2 className="size-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">{photo.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {formatDisplayDate(photo.created_at)}
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-primary/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Photo preview: ${previewPhoto.title}`}
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="relative w-full max-w-4xl overflow-hidden rounded-lg border border-border bg-card p-3 shadow-soft sm:p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate text-base font-extrabold text-foreground">
                  {previewPhoto.title}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {normalizePhotoCategory(previewPhoto.category)} ·{" "}
                  {formatDisplayDate(previewPhoto.created_at)}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Close photo preview"
                onClick={() => setPreviewPhoto(null)}
              >
                <X />
              </Button>
            </div>
            <div className="relative overflow-hidden rounded-md bg-muted">
              <img
                src={previewPhoto.image}
                alt={previewPhoto.title}
                className="max-h-[70vh] w-full object-contain"
              />
            </div>
            {visiblePhotos.length > 1 && previewIndex >= 0 && (
              <div className="mt-3 flex items-center justify-between gap-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const next =
                      visiblePhotos[
                        (previewIndex - 1 + visiblePhotos.length) % visiblePhotos.length
                      ];
                    if (next) setPreviewPhoto(next);
                  }}
                >
                  <ChevronLeft className="size-4" /> Previous
                </Button>
                <span className="text-xs font-semibold text-muted-foreground">
                  {previewIndex + 1} of {visiblePhotos.length}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const next = visiblePhotos[(previewIndex + 1) % visiblePhotos.length];
                    if (next) setPreviewPhoto(next);
                  }}
                >
                  Next <ChevronRight className="size-4" />
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      <AlertDialog
        open={Boolean(photoToDelete)}
        onOpenChange={(open) => {
          if (!open && !deleting) setPhotoToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete hostel photo?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove “{photoToDelete?.title}” (
              {photoToDelete ? normalizePhotoCategory(photoToDelete.category) : ""})? This
              photograph will also be removed from your public listing.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {photoToDelete && !brokenIds[`${photoToDelete.id}:${photoToDelete.image}`] && (
            <div className="overflow-hidden rounded-md border border-border bg-muted">
              <img
                src={photoToDelete.image}
                alt={photoToDelete.title}
                className="aspect-[16/9] max-h-44 w-full object-cover"
              />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                void handleConfirmDelete();
              }}
            >
              {deleting ? "Deleting..." : "Delete photo"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Panel>
  );
}

function BookingsPanel({
  rows,
  isLimited = false,
}: {
  rows: Pick<
    BookingDto,
    | "id"
    | "reference"
    | "guest_name"
    | "hostel_name"
    | "room_type"
    | "stay_duration"
    | "check_in_date"
    | "check_out_date"
    | "billable_days"
    | "daily_rate"
    | "estimated_total"
    | "status"
    | "created_at"
  >[];
  isLimited?: boolean;
}) {
  const queryClient = useQueryClient();
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const handleStatus = async (id: string, nextStatus: "confirmed" | "cancelled") => {
    if (updatingId) return;
    setUpdatingId(id);
    try {
      await updateOwnerBookingStatus(id, nextStatus);
      await queryClient.invalidateQueries({ queryKey: ["owner"] });
      toast.success(`Booking enquiry marked ${nextStatus}.`);
    } catch (err) {
      toast.error(formatApiErrorMessage(err));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <Panel
      title="Bookings & enquiries"
      action={
        isLimited ? (
          <Button variant="ghost" size="sm" asChild>
            <Link to="/owner/bookings">
              See all bookings <ChevronRight className="size-4" />
            </Link>
          </Button>
        ) : undefined
      }
    >
      <div className="dashboard-scrollbar overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase text-muted-foreground">
              <th className="py-3 pr-4">Date</th>
              <th className="py-3 pr-4">Resident</th>
              <th className="py-3 pr-4">Room type</th>
              <th className="py-3 pr-4">Status</th>
              <th className="py-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((booking) => {
              const displayStatus =
                booking.status === "confirmed"
                  ? "Confirmed"
                  : booking.status === "cancelled"
                    ? "Cancelled"
                    : "Pending";
              return (
                <tr key={booking.id} className="border-b border-border last:border-0">
                  <td className="py-4 pr-4">{formatDisplayDate(booking.created_at)}</td>
                  <td className="py-4 pr-4">
                    <span className="block font-bold">{booking.guest_name}</span>
                    <details className="mt-1 text-xs text-muted-foreground">
                      <summary className="cursor-pointer">Booking details</summary>
                      <span className="mt-1 block">
                        {booking.reference} · {booking.hostel_name}
                      </span>
                    </details>
                  </td>
                  <td className="py-4 pr-4">
                    <span>{booking.room_type}</span>
                    {booking.stay_duration && (
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {booking.stay_duration}
                        {booking.stay_duration === "Short Stay" &&
                        booking.check_in_date &&
                        booking.check_out_date
                          ? ` · ${formatDisplayDate(booking.check_in_date)} → ${formatDisplayDate(booking.check_out_date)}`
                          : ""}
                        {booking.stay_duration === "Short Stay" && booking.billable_days
                          ? ` (${booking.billable_days} ${booking.billable_days === 1 ? "day" : "days"})`
                          : ""}
                        {booking.stay_duration === "Short Stay" && booking.estimated_total
                          ? ` · ${formatINR(booking.estimated_total)}`
                          : ""}
                      </span>
                    )}
                  </td>
                  <td className="py-4 pr-4">
                    <span
                      className={`rounded-sm px-2 py-1 text-xs font-bold ${
                        booking.status === "confirmed"
                          ? "bg-green-100 text-green-800"
                          : booking.status === "cancelled"
                            ? "bg-red-100 text-red-800"
                            : "bg-blue-100 text-blue-800"
                      }`}
                    >
                      {displayStatus}
                    </span>
                  </td>
                  <td className="py-4">
                    {booking.status === "pending" ? (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={updatingId === booking.id}
                          onClick={() => void handleStatus(booking.id, "confirmed")}
                        >
                          Confirm
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={updatingId === booking.id}
                          onClick={() => void handleStatus(booking.id, "cancelled")}
                        >
                          Decline
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">Updated</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No booking enquiries yet.
          </p>
        )}
      </div>
    </Panel>
  );
}

function BookingsManager() {
  const [statusFilter, setStatusFilter] = useState("");
  const bookingsQuery = useQuery({
    queryKey: ["owner", "bookings", statusFilter],
    queryFn: () => listOwnerBookings(statusFilter || undefined, 1),
    retry: false,
  });

  if (bookingsQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />;
  }
  if (bookingsQuery.isError && isHostelNotFoundError(bookingsQuery.error)) {
    return <OnboardingRequiredCard />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Confirming an enquiry notifies availability only; update actual room occupancy separately
          in Beds & Occupancy.
        </p>
        <div className="flex gap-2">
          {[
            { value: "", label: "All" },
            { value: "pending", label: "Pending" },
            { value: "confirmed", label: "Confirmed" },
            { value: "cancelled", label: "Cancelled" },
          ].map((opt) => (
            <Button
              key={opt.label}
              size="sm"
              variant={statusFilter === opt.value ? "default" : "outline"}
              onClick={() => setStatusFilter(opt.value)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>
      <BookingsPanel rows={bookingsQuery.data?.results ?? []} />
    </div>
  );
}

function ReviewsManager() {
  const queryClient = useQueryClient();
  const reviewsQuery = useQuery({
    queryKey: ["owner", "reviews"],
    queryFn: () => listOwnerReviews(1),
    retry: false,
  });
  const [replying, setReplying] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [saving, setSaving] = useState(false);

  if (reviewsQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />;
  }
  if (reviewsQuery.isError && isHostelNotFoundError(reviewsQuery.error)) {
    return <OnboardingRequiredCard />;
  }

  const reviews = reviewsQuery.data?.results ?? [];

  const submitReply = async (reviewId: string) => {
    if (!reply.trim() || saving) return;
    setSaving(true);
    try {
      await replyToOwnerReview(reviewId, reply.trim());
      await queryClient.invalidateQueries({ queryKey: ["owner", "reviews"] });
      await queryClient.invalidateQueries({ queryKey: ["hostel", "reviews"] });
      toast.success("Reply saved.");
      setReply("");
      setReplying(null);
    } catch (err) {
      toast.error(formatApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (reviews.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
        No resident reviews yet.
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {reviews.map((review) => (
        <article key={review.id} className="rounded-lg border border-border bg-card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-bold">{review.resident_name}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Resident · {formatDisplayDate(review.created_at)} ·{" "}
                <span className="capitalize">{review.status}</span>
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-sm bg-accent px-2 py-1 text-sm font-bold">
              <Star className="size-3.5 fill-current text-brand-gold" />
              {review.rating}.0
            </span>
          </div>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">“{review.comment}”</p>
          {review.owner_reply && replying !== review.id && (
            <div className="mt-4 rounded-md bg-page-tint p-3 text-xs text-muted-foreground">
              <strong className="text-foreground">Your reply:</strong> {review.owner_reply}
            </div>
          )}
          {replying === review.id ? (
            <div className="mt-4 space-y-2">
              <Textarea
                value={reply}
                onChange={(event) => setReply(event.target.value)}
                placeholder="Write a thoughtful reply"
              />
              <div className="flex gap-2">
                <Button size="sm" disabled={saving} onClick={() => void submitReply(review.id)}>
                  {saving ? "Saving..." : "Save reply"}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setReplying(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="mt-4"
              onClick={() => {
                setReplying(review.id);
                setReply(review.owner_reply || "");
              }}
            >
              {review.owner_reply ? "Edit reply" : "Reply to review"}
            </Button>
          )}
        </article>
      ))}
    </div>
  );
}

function UpdatesManager() {
  const queryClient = useQueryClient();
  const updatesQuery = useQuery({
    queryKey: ["owner", "updates"],
    queryFn: listOwnerUpdates,
    retry: false,
  });
  const [submitting, setSubmitting] = useState(false);

  if (updatesQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />;
  }
  if (updatesQuery.isError && isHostelNotFoundError(updatesQuery.error)) {
    return <OnboardingRequiredCard />;
  }

  const updates = updatesQuery.data?.results ?? [];

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = String(data.get("update") ?? "").trim();
    if (!text) return;
    setSubmitting(true);
    try {
      await createOwnerUpdate(text);
      await queryClient.invalidateQueries({ queryKey: ["owner"] });
      form.reset();
      toast.success("Update posted.");
    } catch (err) {
      toast.error(formatApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
      <Panel title="Post a resident update">
        <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)}>
          <label className="grid gap-1.5 text-sm font-semibold">
            What's new this week?
            <Textarea
              name="update"
              required
              minLength={5}
              maxLength={240}
              placeholder="Share a useful update with residents"
              className="min-h-32"
            />
          </label>
          <p className="text-xs text-muted-foreground">
            5–240 characters. Keep notices clear, practical, and kind.
          </p>
          <Button type="submit" variant="secondary" disabled={submitting}>
            {submitting ? "Posting..." : "Post update"}
          </Button>
        </form>
      </Panel>
      <Panel title="Recent updates">
        {updates.length === 0 ? (
          <p className="text-sm text-muted-foreground">No weekly updates posted yet.</p>
        ) : (
          <div className="space-y-4">
            {updates.map((update) => (
              <article
                key={update.id}
                className="flex gap-3 border-b border-border pb-4 last:border-0 last:pb-0"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-primary">
                  <Check className="size-4" />
                </span>
                <div>
                  <p className="text-sm leading-6">{update.message}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Posted {formatDisplayDate(update.created_at)}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

function Reports() {
  const reportsQuery = useQuery({
    queryKey: ["owner", "reports"],
    queryFn: getOwnerReports,
    retry: false,
  });
  const [exporting, setExporting] = useState(false);

  if (reportsQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />;
  }
  if (reportsQuery.isError && isHostelNotFoundError(reportsQuery.error)) {
    return <OnboardingRequiredCard />;
  }

  const data = reportsQuery.data;
  if (!data) return null;

  const exportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const blob = await downloadOwnerReportCsv();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "sri-sadan-room-report.csv";
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success("CSV report downloaded.");
    } catch (err) {
      toast.error(formatApiErrorMessage(err, "Could not download CSV report."));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <Panel
        title="Occupancy report"
        action={
          <Button size="sm" variant="outline" disabled={exporting} onClick={() => void exportCsv()}>
            <ArrowDownToLine className="size-4" />
            {exporting ? "Exporting..." : "Export CSV"}
          </Button>
        }
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-md bg-muted p-4">
            <p className="text-xs text-muted-foreground">Bed occupancy</p>
            <p className="mt-2 text-2xl font-extrabold">{data.occupancy_percentage}%</p>
            <div className="mt-3">
              <OccupancyBar occupied={data.filled_beds} total={data.total_beds} />
            </div>
          </div>
          <div className="rounded-md bg-muted p-4">
            <p className="text-xs text-muted-foreground">Open beds</p>
            <p className="mt-2 text-2xl font-extrabold">{data.available_beds}</p>
            <p className="mt-1 text-xs text-muted-foreground">Available for enquiries</p>
          </div>
          <div className="rounded-md bg-muted p-4">
            <p className="text-xs text-muted-foreground">Booking enquiries</p>
            <p className="mt-2 text-2xl font-extrabold">{data.total_bookings}</p>
            <p className="mt-1 text-xs text-muted-foreground">Across all statuses</p>
          </div>
        </div>
      </Panel>
      <Panel title="Floor-by-floor occupancy">
        {data.floor_breakdown.length === 0 ? (
          <p className="text-sm text-muted-foreground">No floors or rooms recorded yet.</p>
        ) : (
          <div className="space-y-5">
            {data.floor_breakdown.map((floor) => (
              <div key={floor.floor_id}>
                <div className="mb-2 flex justify-between text-sm">
                  <span className="font-semibold">Floor {floor.floor_number}</span>
                  <span className="text-muted-foreground">
                    {floor.filled_beds} / {floor.total_beds} beds
                  </span>
                </div>
                <OccupancyBar occupied={floor.filled_beds} total={floor.total_beds} />
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

function UpdatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, logout, refreshUser } = useAuth();
  const settingsQuery = useQuery({
    queryKey: ["owner", "settings"],
    queryFn: getOwnerSettings,
    retry: false,
  });
  const [updating, setUpdating] = useState(false);

  if (settingsQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />;
  }

  const data = settingsQuery.data;

  const toggleNotifications = async (checked: boolean) => {
    if (updating) return;
    setUpdating(true);
    try {
      await updateOwnerSettings(checked);
      await refreshUser();
      await queryClient.invalidateQueries({ queryKey: ["owner"] });
      toast.success("Notification preferences updated.");
    } catch (err) {
      toast.error(formatApiErrorMessage(err));
    } finally {
      setUpdating(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    toast.success("Logged out.");
    void navigate({ to: "/login" });
  };

  const previewHref = data?.hostel_id
    ? data.verification_status === "approved"
      ? `/hostels/${data.hostel_id}`
      : `/hostels/${data.hostel_id}?preview=owner`
    : null;

  return (
    <div className="space-y-8">
      {user && !user.has_hostel ? (
        <OnboardingRequiredCard />
      ) : (
        <>
          <HostelUpdateEditor />
          <div className="space-y-3 border-t border-border pt-6">
            <div>
              <h2 className="text-xl font-extrabold text-foreground">
                Building Information (Floors & Rooms)
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Add or update floors, rooms, capacity, and monthly rents.
              </p>
            </div>
            <RoomsManager />
          </div>
          <div className="space-y-3 border-t border-border pt-6">
            <div>
              <h2 className="text-xl font-extrabold text-foreground">Hostel Features</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Select amenities available at your property.
              </p>
            </div>
            <FacilitiesManager />
          </div>
          <div className="space-y-3 border-t border-border pt-6">
            <div>
              <h2 className="text-xl font-extrabold text-foreground">Gallery Photos</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Upload or remove photos shown on your public listing.
              </p>
            </div>
            <PhotosManager />
          </div>
        </>
      )}

      <div className="max-w-3xl space-y-5 border-t border-border pt-6">
        <Panel title="Notifications">
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span>
              <span className="block text-sm font-bold">Booking notifications</span>
              <span className="mt-1 block text-xs text-muted-foreground">
                Show a dashboard alert when new booking enquiries arrive.
              </span>
            </span>
            <input
              type="checkbox"
              className="size-5 accent-primary"
              disabled={updating}
              checked={Boolean(data?.notifications_enabled ?? true)}
              onChange={(event) => void toggleNotifications(event.target.checked)}
            />
          </label>
        </Panel>
        <Panel title="Account session">
          <p className="text-sm leading-6 text-muted-foreground">
            Your hostel profile, rooms, occupancy, photos, and bookings are stored securely on the
            SRI SADAN server.
          </p>
          <Button variant="outline" className="mt-4 gap-2" onClick={() => void handleLogout()}>
            <LogOut className="size-4" /> Log out of owner workspace
          </Button>
        </Panel>
        <Panel title="Public property">
          {data?.hostel_id ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-bold">{data.hostel_name}</p>
                <p className="mt-1 text-sm text-muted-foreground">{data.hostel_address}</p>
                <p className="mt-1 text-xs capitalize text-muted-foreground">
                  Verification status: {data.verification_status}
                </p>
              </div>
              {previewHref && (
                <Button variant="secondary" asChild>
                  <a href={previewHref}>Preview public page</a>
                </Button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-muted-foreground">No hostel submitted yet.</p>
              <Button variant="secondary" asChild>
                <Link to="/list-your-hostel">List your hostel</Link>
              </Button>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
