import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronRight,
  Clock3,
  HeartHandshake,
  Image as ImageIcon,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getFacilityIcon } from "@/components/facility-icon";
import { PropertyCard } from "@/components/property-card";
import { PublicShell } from "@/components/public-shell";
import { SearchPanel } from "@/components/search-panel";
import { createBookingEnquiry, createVisitorBookingEnquiry } from "@/lib/api/bookings";
import { formatApiErrorMessage } from "@/lib/api/client";
import {
  applyHostelApplication,
  getFacilitiesCatalog,
  getFeaturedHostels,
  getHostelAreas,
  getHostelCities,
  getHostelDetail,
  getHostelFacilities,
  getHostelFoodMenu,
  getHostelPhotos,
  getHostelReviews,
  getHostelRooms,
  listHostels,
  postHostelReview,
} from "@/lib/api/hostels";
import { submitContactInquiry } from "@/lib/api/interactions";
import { getOwnerPreview } from "@/lib/api/owner";
import {
  mapHostelSummaryToProperty,
  type AccommodationType,
  type FacilityDto,
  type FoodMenuDayDto,
  type HostelPhotoDto,
  type ReviewDto,
  type RoomListingSummaryDto,
  type StayDuration,
} from "@/lib/api/types";
import { useAuth } from "@/lib/auth-context";
import {
  ACCOMMODATION_TYPES,
  FACILITY_ITEMS,
  GALLERY_CATEGORIES,
  formatDisplayDate,
  formatINR,
  normalizeFacilityTitle,
  normalizePhotoCategory,
} from "@/lib/stays-data";

type SitePageName =
  | "home"
  | "listings"
  | "detail"
  | "facilities"
  | "rooms"
  | "food"
  | "photos"
  | "contact"
  | "list-hostel";

export function SitePage({ page, propertyId }: { page: SitePageName; propertyId?: string }) {
  let content: ReactNode;
  switch (page) {
    case "home":
      content = <HomePage />;
      break;
    case "listings":
      content = <ListingsPage />;
      break;
    case "detail":
      content = <DetailPage propertyId={propertyId ?? ""} />;
      break;
    case "facilities":
      content = <FacilitiesPage />;
      break;
    case "rooms":
      content = <RoomsPage />;
      break;
    case "food":
      content = <FoodPage />;
      break;
    case "photos":
      content = <PhotosPage />;
      break;
    case "contact":
      content = <ContactPage />;
      break;
    case "list-hostel":
      content = <ListHostelPage />;
      break;
  }
  return <PublicShell>{content}</PublicShell>;
}

function PageIntro({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="max-w-3xl">
      <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary">{eyebrow}</p>
      <h1 className="mt-3 text-3xl font-extrabold leading-tight text-foreground sm:text-4xl">
        {title}
      </h1>
      <p className="mt-3 max-w-2xl text-base leading-7 text-muted-foreground">{description}</p>
    </div>
  );
}

function HomePage() {
  const navigate = useNavigate();
  const { searchCity, searchArea, searchType, searchDuration, setSearchFilters } = useAuth();

  const featuredQuery = useQuery({
    queryKey: ["hostels", "featured"],
    queryFn: getFeaturedHostels,
    staleTime: 30_000,
  });

  const featuredProperties = (featuredQuery.data?.results ?? []).map(mapHostelSummaryToProperty);

  const onSearch = (
    city: string,
    type: AccommodationType | "Any",
    duration: StayDuration,
    area: string,
  ) => {
    setSearchFilters(city, type, duration, area);
    void navigate({ to: "/verified-listings" });
  };

  return (
    <>
      <section className="home-hero relative isolate min-h-[520px] border-b border-border">
        <div className="mx-auto flex min-h-[520px] max-w-7xl items-center px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="w-full max-w-[760px]">
            <div className="mb-5 inline-flex items-center gap-2 rounded-sm border border-border bg-background/90 px-3 py-2 text-xs font-bold text-primary">
              <ShieldCheck className="size-4 text-brand-gold" /> Trusted stays across India
            </div>
            <h1 className="max-w-[620px] text-4xl font-extrabold leading-[1.08] text-primary sm:text-5xl">
              Find Your Stay.
              <br />
              Feel at Home.
            </h1>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button asChild>
                <Link to="/login">Log in</Link>
              </Button>
            </div>
            <p className="mt-5 max-w-xl text-base leading-7 text-foreground sm:text-lg">
              Discover verified hostels and PGs across India, with the right room, everyday
              comforts, and a place to belong.
            </p>
            <div className="mt-8 max-w-[820px]">
              <SearchPanel
                initialCity={searchCity}
                initialArea={searchArea}
                initialType={searchType}
                initialDuration={searchDuration}
                onSearch={onSearch}
              />
            </div>
            <p className="mt-3 text-xs font-medium text-muted-foreground">
              No booking fee · Real local stays · Monthly prices upfront
            </p>
          </div>
        </div>
      </section>

      <section className="border-b border-border bg-background">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-7 sm:px-6 md:grid-cols-4 lg:px-8">
          {[
            { icon: ShieldCheck, title: "Trusted & verified", sub: "Every stay checked" },
            { icon: Sparkles, title: "Fair monthly prices", sub: "Clear costs upfront" },
            { icon: HeartHandshake, title: "Dedicated support", sub: "Here when you need us" },
            { icon: Star, title: "Real resident reviews", sub: "Experiences that matter" },
          ].map(({ icon: Icon, title, sub }) => (
            <div key={title} className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-md bg-accent text-primary">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-foreground">{title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <PageIntro
            eyebrow="A good place to begin"
            title="Popular stays near you"
            description="Explore welcoming, verified hostels in some of India's most loved cities."
          />
          <Button variant="outline" asChild>
            <Link to="/verified-listings">
              See all stays <ChevronRight className="size-4" />
            </Link>
          </Button>
        </div>

        {featuredQuery.isLoading ? (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-80 animate-pulse rounded-lg border border-border bg-muted"
              />
            ))}
          </div>
        ) : featuredQuery.isError ? (
          <div className="mt-8 rounded-lg border border-border bg-card p-6 text-sm text-destructive">
            Could not load verified stays right now. Please try again shortly.
          </div>
        ) : featuredProperties.length === 0 ? (
          <div className="mt-8 rounded-lg border border-dashed border-border bg-card px-6 py-12 text-center">
            <h2 className="text-xl font-bold">Verified stays coming soon</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Properties appear here once our team completes physical verification.
            </p>
            <Button variant="secondary" className="mt-5" asChild>
              <Link to="/list-your-hostel">List your hostel</Link>
            </Button>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {featuredProperties.map((property) => (
              <PropertyCard key={property.id} property={property} />
            ))}
          </div>
        )}
      </section>

      <section className="bg-page-tint">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1.2fr_1fr] md:items-center lg:px-8 lg:py-14">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary">
              For property owners
            </p>
            <h2 className="mt-3 text-3xl font-extrabold leading-tight text-foreground">
              A better way to welcome residents.
            </h2>
            <p className="mt-3 max-w-xl leading-7 text-muted-foreground">
              Share your property with people looking for a dependable place to stay. Every listing
              is physically verified before it goes live.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 md:justify-end">
            <Button variant="secondary" asChild>
              <Link to="/list-your-hostel">List your hostel</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/owner/dashboard">Owner dashboard</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}

function ListingsPage() {
  const {
    searchCity,
    searchArea,
    searchType,
    searchDuration,
    setSearchFilters,
    minMonthlyRent,
    maxMonthlyRent,
    minDailyRent,
    maxDailyRent,
    setPriceFilters,
    resetPriceFilters,
  } = useAuth();
  const [sort, setSort] = useState<"recommended" | "price">("recommended");
  const [page, setPage] = useState(1);

  const ordering = sort === "price" ? "monthly_rent" : "-rating";
  const listingsQuery = useQuery({
    queryKey: [
      "hostels",
      "list",
      searchCity,
      searchArea,
      searchType,
      searchDuration,
      ordering,
      minMonthlyRent,
      maxMonthlyRent,
      minDailyRent,
      maxDailyRent,
      page,
    ],
    queryFn: () =>
      listHostels({
        city: searchCity,
        locality: searchArea,
        accommodation: searchType,
        stayDuration: searchDuration,
        ordering,
        ...(minMonthlyRent != null ? { minMonthlyRent } : {}),
        ...(maxMonthlyRent != null ? { maxMonthlyRent } : {}),
        ...(minDailyRent != null ? { minDailyRent } : {}),
        ...(maxDailyRent != null ? { maxDailyRent } : {}),
        page,
        pageSize: 9,
      }),
    staleTime: 15_000,
  });

  const properties = (listingsQuery.data?.results ?? []).map(mapHostelSummaryToProperty);
  const totalCount = listingsQuery.data?.count ?? 0;

  const onSearch = (
    city: string,
    type: AccommodationType | "Any",
    duration: StayDuration,
    area: string,
  ) => {
    setSearchFilters(city, type, duration, area);
    setPage(1);
  };

  const locationSummary =
    searchArea && searchCity
      ? `in ${searchArea}, ${searchCity}`
      : searchCity
        ? `in ${searchCity}`
        : "across India";

  const hasPriceFilter =
    minMonthlyRent != null || maxMonthlyRent != null || minDailyRent != null || maxDailyRent != null;

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <PageIntro
        eyebrow="Verified listings"
        title="Find a place that feels right."
        description="Compare trusted hostels and PG stays by city, room type, price, and the details that make everyday living easier."
      />
      <div className="mt-7 grid gap-3 lg:grid-cols-[1fr_auto] lg:items-end">
        <SearchPanel
          initialCity={searchCity}
          initialArea={searchArea}
          initialType={searchType}
          initialDuration={searchDuration}
          onSearch={onSearch}
        />
        <div className="space-y-3">
          <label className="grid gap-1.5 text-xs font-bold text-muted-foreground">
            Sort by
            <select
              className="form-control min-w-48"
              value={sort}
              onChange={(event) => {
                setSort(event.target.value === "price" ? "price" : "recommended");
                setPage(1);
              }}
            >
              <option value="recommended">Top rated</option>
              <option value="price">Lowest monthly rent</option>
            </select>
          </label>
        </div>
      </div>
      <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <p className="text-sm text-muted-foreground">
          <strong className="text-foreground">{totalCount}</strong> verified stays {locationSummary}
        </p>
        <div className="flex flex-wrap gap-2">
          {(["Any", ...ACCOMMODATION_TYPES] as const).map((type) => (
            <Button
              key={type}
              size="sm"
              variant={searchType === type ? "default" : "outline"}
              onClick={() => {
                setSearchFilters(searchCity, type, undefined, searchArea);
                setPage(1);
              }}
            >
              {type === "Any" ? "All types" : type}
            </Button>
          ))}
          {(searchType !== "Any" || searchDuration !== "Monthly Stay" || hasPriceFilter) && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchFilters(searchCity, "Any", "Monthly Stay", searchArea);
                resetPriceFilters();
                setPage(1);
              }}
            >
              Clear filters
            </Button>
          )}
        </div>
        {(searchType !== "Any" || hasPriceFilter) && (
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            {searchType !== "Any" && <span className="rounded-md bg-muted px-2 py-1">{searchType}</span>}
            {minMonthlyRent != null && (
              <span className="rounded-md bg-muted px-2 py-1">₹{minMonthlyRent}+/mo</span>
            )}
            {maxMonthlyRent != null && (
              <span className="rounded-md bg-muted px-2 py-1">≤₹{maxMonthlyRent}/mo</span>
            )}
          </div>
        )}
      </div>

      {listingsQuery.isLoading ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="h-80 animate-pulse rounded-lg border border-border bg-muted"
            />
          ))}
        </div>
      ) : listingsQuery.isError ? (
        <div className="mt-8 rounded-lg border border-border bg-card p-6 text-center">
          <p className="font-bold text-destructive">Unable to load stays right now</p>
          <p className="mt-2 text-sm text-muted-foreground">
            {formatApiErrorMessage(listingsQuery.error)}
          </p>
          <Button variant="outline" className="mt-4" onClick={() => void listingsQuery.refetch()}>
            Retry
          </Button>
        </div>
      ) : properties.length > 0 ? (
        <>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {properties.map((property) => (
              <PropertyCard key={property.id} property={property} />
            ))}
          </div>
          {(listingsQuery.data?.previous || listingsQuery.data?.next) && (
            <div className="mt-8 flex items-center justify-between border-t border-border pt-6">
              <Button
                variant="outline"
                disabled={!listingsQuery.data?.previous}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-sm font-semibold text-muted-foreground">Page {page}</span>
              <Button
                variant="outline"
                disabled={!listingsQuery.data?.next}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      ) : (
        <div className="mt-8 rounded-lg border border-dashed border-border bg-card px-6 py-12 text-center">
          <h2 className="text-xl font-bold">No stays match those filters yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Try another city or accommodation type.
          </p>
          <Button
            variant="outline"
            className="mt-5"
            onClick={() => {
              setSearchFilters("", "Any", "Monthly Stay", "");
              setPage(1);
            }}
          >
            Clear filters
          </Button>
        </div>
      )}

      <div className="mt-10 rounded-lg border border-border bg-page-tint p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-bold">A property owner?</p>
            <p className="mt-1 text-sm text-muted-foreground">
              List your hostel with SRI SADAN and reach more residents.
            </p>
          </div>
          <Button variant="secondary" asChild>
            <Link to="/list-your-hostel">List your hostel</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function calculateBillableDays(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 0;
  const inParts = checkIn.split("-").map(Number);
  const outParts = checkOut.split("-").map(Number);
  if (inParts.length !== 3 || outParts.length !== 3) return 0;
  const inUtc = Date.UTC(inParts[0]!, inParts[1]! - 1, inParts[2]!);
  const outUtc = Date.UTC(outParts[0]!, outParts[1]! - 1, outParts[2]!);
  if (Number.isNaN(inUtc) || Number.isNaN(outUtc) || outUtc <= inUtc) return 0;
  return Math.round((outUtc - inUtc) / 86_400_000);
}

function DetailPage({ propertyId }: { propertyId: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, searchDuration } = useAuth();
  const [isOwnerPreview, setIsOwnerPreview] = useState(false);
  const ownerPreviewActive = isOwnerPreview && user?.role === "owner";
  const [activeTab, setActiveTab] = useState((isAuthenticated || ownerPreviewActive) ? "Overview" : "Facilities");
  const [lightbox, setLightbox] = useState<{
    image: string;
    title?: string;
    category?: string;
  } | null>(null);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [stayDuration, setStayDuration] = useState<StayDuration>(searchDuration);
  const [selectedRoomOption, setSelectedRoomOption] = useState<string>("general");
  const [checkInDate, setCheckInDate] = useState("");
  const [checkOutDate, setCheckOutDate] = useState("");
  const [bookingNotes, setBookingNotes] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [brokenOverviewIds, setBrokenOverviewIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setStayDuration(searchDuration);
  }, [searchDuration, propertyId]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      setIsOwnerPreview(params.get("preview") === "owner");
    }
  }, [propertyId]);

  useEffect(() => {
    if (bookingModalOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [bookingModalOpen]);

  const previewQuery = useQuery({
    queryKey: ["owner", "preview", propertyId],
    queryFn: getOwnerPreview,
    enabled: ownerPreviewActive,
  });

  const detailQuery = useQuery({
    queryKey: ["hostel", "detail", propertyId],
    queryFn: () => getHostelDetail(propertyId),
    enabled: Boolean(propertyId) && !ownerPreviewActive,
  });

  const facilitiesCatalogQuery = useQuery({
    queryKey: ["facilities-catalog"],
    queryFn: getFacilitiesCatalog,
    staleTime: 60_000,
  });

  const facilitiesQuery = useQuery({
    queryKey: ["hostel", "facilities", propertyId],
    queryFn: () => getHostelFacilities(propertyId),
    enabled: Boolean(detailQuery.data) && !ownerPreviewActive,
  });

  const roomsQuery = useQuery({
    queryKey: ["hostel", "rooms", propertyId],
    queryFn: () => getHostelRooms(propertyId),
    enabled: Boolean(detailQuery.data) && !ownerPreviewActive,
  });

  const menuQuery = useQuery({
    queryKey: ["hostel", "food-menu", propertyId],
    queryFn: () => getHostelFoodMenu(propertyId),
    enabled: Boolean(detailQuery.data) && !ownerPreviewActive,
  });

  const photosQuery = useQuery({
    queryKey: ["hostel", "photos", propertyId],
    queryFn: () => getHostelPhotos(propertyId),
    enabled: Boolean(detailQuery.data) && !ownerPreviewActive,
  });

  const reviewsQuery = useQuery({
    queryKey: ["hostel", "reviews", propertyId],
    queryFn: () => getHostelReviews(propertyId),
    enabled: Boolean(detailQuery.data) && !ownerPreviewActive,
  });

  const isLoading = ownerPreviewActive ? previewQuery.isLoading : detailQuery.isLoading;
  const detail = ownerPreviewActive ? previewQuery.data?.hostel : detailQuery.data;

  useEffect(() => {
    if (!detail) return;
    const supportsMonthly = detail.supports_monthly_stay !== false;
    const supportsShort = Boolean(detail.supports_short_stay);
    if (stayDuration === "Short Stay" && !supportsShort && supportsMonthly) {
      setStayDuration("Monthly Stay");
    } else if (stayDuration === "Monthly Stay" && !supportsMonthly && supportsShort) {
      setStayDuration("Short Stay");
    }
  }, [detail, stayDuration]);

  if (isLoading) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-96 animate-pulse rounded-lg border border-border bg-muted" />
      </main>
    );
  }

  if (!detail) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <PageIntro
          eyebrow="Stay details"
          title="This stay is not available."
          description="It may not be verified yet or may have moved. Browse our verified listings to discover another welcoming place."
        />
        <Button className="mt-6" asChild>
          <Link to="/verified-listings">Browse verified stays</Link>
        </Button>
      </main>
    );
  }

  const property = mapHostelSummaryToProperty(detail);
  const monthlySummaries: RoomListingSummaryDto[] = ownerPreviewActive
    ? (previewQuery.data?.room_listings ?? [])
    : (roomsQuery.data?.monthly_results ?? roomsQuery.data?.results ?? []);
  const shortStaySummaries: RoomListingSummaryDto[] = ownerPreviewActive
    ? (previewQuery.data?.short_stay_room_listings ?? [])
    : (roomsQuery.data?.short_stay_results ?? []);
  const roomSummaries: RoomListingSummaryDto[] =
    stayDuration === "Short Stay" ? shortStaySummaries : monthlySummaries;
  const facilities: FacilityDto[] = ownerPreviewActive
    ? detail.facility_items
    : (facilitiesQuery.data?.results ?? detail.facility_items ?? []);
  const menuDays: FoodMenuDayDto[] = ownerPreviewActive
    ? (previewQuery.data?.food_menu ?? [])
    : (menuQuery.data?.menu ?? []);
  const foodNote = detail.food_note;
  const mealTimings = detail.meal_timings;
  const photos: HostelPhotoDto[] = ownerPreviewActive
    ? (previewQuery.data?.photos ?? [])
    : (photosQuery.data?.results ?? []);
  const reviews: ReviewDto[] = ownerPreviewActive ? [] : (reviewsQuery.data?.results ?? []);

  const tabs = (isAuthenticated || ownerPreviewActive)
    ? ["Overview", "Facilities", "Rooms & Sharing", "Food Menu", "Photos", "Reviews"]
    : ["Facilities", "Rooms & Sharing", "Food Menu", "Photos", "Reviews"];

  const submitBooking = async (
    roomSharing: number | null,
    roomTypeLabel: string,
    notes = "",
    options?: {
      duration?: StayDuration;
      checkIn?: string;
      checkOut?: string;
    },
  ) => {
    const activeDuration = options?.duration ?? stayDuration;
    if (ownerPreviewActive || detail.verification_status !== "approved") {
      toast.error("Booking enquiries can only be submitted on published verified listings.");
      return;
    }
    if (activeDuration === "Short Stay") {
      if (roomSharing == null) {
        setBookingError("Please select an available short-stay room option.");
        return;
      }
      if (!options?.checkIn || !options?.checkOut) {
        setBookingError("Please choose both From Date (Check-in) and To Date (Check-out).");
        return;
      }
      if (calculateBillableDays(options.checkIn, options.checkOut) <= 0) {
        setBookingError("Check-out date must be later than check-in date.");
        return;
      }
    }
    if (submittingBooking) return;
    setBookingError("");
    setSubmittingBooking(true);
    try {
      if (isAuthenticated && user) {
        if (user.role !== "resident") {
          toast.error("Please sign in with a resident account to submit booking enquiries.");
          return;
        }
        const payload: Parameters<typeof createBookingEnquiry>[0] = {
          hostel_id: detail.id,
          room_sharing: roomSharing,
          room_type: roomTypeLabel,
          stay_duration: activeDuration,
          notes,
        };
        if (activeDuration === "Short Stay" && options?.checkIn && options?.checkOut) {
          payload.check_in_date = options.checkIn;
          payload.check_out_date = options.checkOut;
        }
        const booking = await createBookingEnquiry(payload);
        toast.success(
          `Enquiry ${booking.reference} sent for ${booking.room_type}. The property owner will follow up.`,
        );
        setBookingModalOpen(false);
        setBookingNotes("");
        setCheckInDate("");
        setCheckOutDate("");
        void queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
      } else {
        if (!guestName || !guestPhone || !guestEmail) {
          setBookingError("Please enter your name, phone, and email to submit an enquiry.");
          return;
        }
        const payload: Parameters<typeof createVisitorBookingEnquiry>[0] = {
          guest_name: guestName,
          guest_phone: guestPhone,
          guest_email: guestEmail,
          hostel_id: detail.id,
          room_sharing: roomSharing,
          room_type: roomTypeLabel,
          stay_duration: activeDuration,
          notes,
        };
        if (activeDuration === "Short Stay" && options?.checkIn && options?.checkOut) {
          payload.check_in_date = options.checkIn;
          payload.check_out_date = options.checkOut;
        }
        const booking = await createVisitorBookingEnquiry(payload);
        toast.success(
          `Enquiry ${booking.reference} sent for ${booking.room_type}. The property owner will follow up.`,
        );
        setBookingModalOpen(false);
        setGuestName("");
        setGuestPhone("");
        setGuestEmail("");
        setBookingNotes("");
        setCheckInDate("");
        setCheckOutDate("");
      }
    } catch (err) {
      const msg = formatApiErrorMessage(err, "Could not submit your booking enquiry.");
      setBookingError(msg);
      toast.error(msg);
    } finally {
      setSubmittingBooking(false);
    }
  };

  const openBookingDialog = (preferredDuration?: StayDuration, preferredRoomSharing?: number) => {
    const targetDuration = preferredDuration ?? stayDuration;
    const targetRooms = targetDuration === "Short Stay" ? shortStaySummaries : monthlySummaries;
    setStayDuration(targetDuration);
    setBookingError("");
    if (!isAuthenticated) {
      setGuestName("");
      setGuestPhone("");
      setGuestEmail("");
    }
    if (preferredRoomSharing !== undefined) {
      setSelectedRoomOption(String(preferredRoomSharing));
    } else if (targetRooms[0]) {
      setSelectedRoomOption(String(targetRooms[0].sharing));
    } else {
      setSelectedRoomOption(targetDuration === "Short Stay" ? "" : "general");
    }
    setBookingModalOpen(true);
  };

  const handleStayDurationSwitch = (nextDuration: StayDuration) => {
    setStayDuration(nextDuration);
    setBookingError("");
    if (nextDuration === "Monthly Stay") {
      setCheckInDate("");
      setCheckOutDate("");
      setSelectedRoomOption(monthlySummaries[0] ? String(monthlySummaries[0].sharing) : "general");
    } else {
      setSelectedRoomOption(
        shortStaySummaries[0] ? String(shortStaySummaries[0].sharing) : "",
      );
    }
  };

  const todayIso = getTodayIsoDate();
  const billableDays = calculateBillableDays(checkInDate, checkOutDate);
  const selectedShortRoom =
    stayDuration === "Short Stay"
      ? shortStaySummaries.find((r) => String(r.sharing) === selectedRoomOption)
      : undefined;
  const dailyRateNum = selectedShortRoom ? Number(selectedShortRoom.rent) : 0;
  const estimatedShortTotal =
    billableDays > 0 && dailyRateNum > 0 ? billableDays * dailyRateNum : 0;

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8 lg:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/verified-listings"
          className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"
        >
          <ChevronRight className="size-4 rotate-180" />
          All verified stays
        </Link>
        {ownerPreviewActive && (
          <Button variant="outline" size="sm" asChild>
            <Link to="/owner/dashboard">Return to owner dashboard</Link>
          </Button>
        )}
      </div>

      {ownerPreviewActive && detail.verification_status !== "approved" && (
        <div className="mt-4 rounded-md border border-border bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground">
          Owner preview · Verification status:{" "}
          <span className="capitalize">{detail.verification_status}</span>. This property is not
          visible to the public until physical verification is approved.
        </div>
      )}

      <div className="mt-5 overflow-hidden rounded-lg border border-border bg-card">
        <img
          key={property.image}
          src={property.image}
          alt={`${property.name} hostel building`}
          className="max-h-[500px] min-h-56 w-full object-cover"
          onError={(event) => {
            if (!event.currentTarget.dataset["fallbackApplied"]) {
              event.currentTarget.dataset["fallbackApplied"] = "1";
              event.currentTarget.src = "/images/sri-sadan-building.png";
            }
          }}
        />
        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {detail.verification_status === "approved" ? (
                <span className="inline-flex items-center gap-1.5 rounded-sm bg-accent px-2.5 py-1 text-xs font-bold text-primary">
                  <ShieldCheck className="size-4 text-brand-gold" />
                  Verified property
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-sm bg-muted px-2.5 py-1 text-xs font-bold capitalize text-muted-foreground">
                  {detail.verification_status} verification
                </span>
              )}
              <span className="rounded-sm bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                {property.accommodation}
              </span>
            </div>
            <h1 className="mt-3 text-3xl font-extrabold text-foreground sm:text-4xl">
              {property.name}
            </h1>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="size-4" />
              {property.locality}, {property.city}
            </p>
            <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-foreground">
              <Star className="size-4 fill-current text-brand-gold" />
              {property.reviews > 0 ? (
                <>
                  {property.rating.toFixed(1)}
                  <span className="font-normal text-muted-foreground">
                    ({property.reviews} resident reviews)
                  </span>
                </>
              ) : (
                <span className="font-normal text-muted-foreground">No reviews yet</span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 lg:justify-end">
          <div className="min-w-0">
            <strong className="block text-2xl font-extrabold text-primary">
              {formatINR(property.monthlyRent)}/month
            </strong>
            {property.dailyRent != null && property.supportsShortStay ? (
              <span className="block text-xs text-muted-foreground">
                {formatINR(property.dailyRent)}/day
              </span>
            ) : null}
          </div>
        {!(
          isAuthenticated &&
          user?.role === "resident"
        ) && (
          <Button variant="secondary" size="lg" onClick={() => openBookingDialog()}>
            Book your slot
          </Button>
        )}
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Rooms", value: property.rooms },
          { label: "Floors", value: property.floors },
          { label: "Beds", value: property.beds },
          { label: "Lift", value: property.lift ? "Available" : "Not available" },
        ].map((stat) => (
          <div key={stat.label} className="rounded-md border border-border bg-card px-4 py-4">
            <p className="text-xs font-semibold text-muted-foreground">{stat.label}</p>
            <p className="mt-1 text-lg font-extrabold text-foreground">{stat.value}</p>
          </div>
        ))}
      </div>

      <div
        className="dashboard-scrollbar mt-8 flex gap-1 overflow-x-auto border-b border-border"
        role="tablist"
        aria-label="Hostel information"
      >
        {tabs.map((tab) => (
          <Button
            key={tab}
            role="tab"
            aria-selected={activeTab === tab}
            variant="ghost"
            className={`shrink-0 rounded-none border-b-2 px-4 ${activeTab === tab ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </Button>
        ))}
      </div>

      <div className="py-8" role="tabpanel">
        {activeTab === "Overview" && (
          <div className="grid gap-8 lg:grid-cols-[1.35fr_0.65fr]">
            <div>
              <h2 className="text-2xl font-extrabold">A little more about this stay</h2>
              <p className="mt-3 max-w-3xl leading-7 text-muted-foreground">
                {property.description || detail.address}
              </p>
              <h3 className="mt-8 text-lg font-bold">Why residents choose it</h3>
              {facilities.length > 0 ? (
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {facilities.map((facility) => {
                    const Icon = getFacilityIcon(facility.icon);
                    return (
                      <li
                        key={facility.id}
                        className="flex items-center gap-2.5 rounded-md border border-border bg-card px-3 py-2.5 text-sm font-medium"
                      >
                        <span className="grid size-8 shrink-0 place-items-center rounded-sm bg-accent text-primary">
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <span>{normalizeFacilityTitle(facility.title)}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  Amenities list will be updated by the property owner soon.
                </p>
              )}
              {photos.length > 0 && (
                <div className="mt-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-bold">Hostel photos</h3>
                    <Button
                      type="button"
                      variant="link"
                      className="h-auto p-0 text-sm"
                      onClick={() => setActiveTab("Photos")}
                    >
                      View all {photos.length} {photos.length === 1 ? "photo" : "photos"}
                    </Button>
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    {photos.slice(0, 3).map((item) => {
                      const cat = normalizePhotoCategory(item.category);
                      const isBroken = Boolean(brokenOverviewIds[item.id]);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={isBroken}
                          className="group relative overflow-hidden rounded-md border border-border bg-card text-left"
                          onClick={() =>
                            setLightbox({
                              image: item.image,
                              title: item.title,
                              category: cat,
                            })
                          }
                        >
                          {isBroken ? (
                            <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-muted p-4 text-center text-xs text-muted-foreground">
                              <ImageIcon className="size-6" aria-hidden="true" />
                              <span>Photo unavailable</span>
                            </div>
                          ) : (
                            <img
                              src={item.image}
                              alt={item.title}
                              className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                              onError={() =>
                                setBrokenOverviewIds((prev) => ({ ...prev, [item.id]: true }))
                              }
                            />
                          )}
                          <span className="absolute inset-x-0 bottom-0 truncate bg-primary/85 px-2.5 py-1.5 text-xs font-semibold text-primary-foreground">
                            {item.title}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <div className="rounded-lg border border-border bg-page-tint p-5">
              <h3 className="text-lg font-bold">A comfortable place to land</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Verified by SRI SADAN for safe, clean, and dependable resident living. Enquiries
                connect directly with the property owner.
              </p>
              {!(
                isAuthenticated && user?.role === "resident"
              ) && (
                <Button
                  className="mt-5 w-full"
                  variant="secondary"
                  onClick={() => openBookingDialog()}
                >
                  Ask about availability
                </Button>
              )}
            </div>
          </div>
        )}
        {activeTab === "Facilities" && (
          <FacilityGrid
            compact
            catalog={facilitiesCatalogQuery.data?.results}
            selectedTitles={facilities.map((f) => f.title)}
          />
        )}
        {activeTab === "Rooms & Sharing" && (
          <RoomCards
            rooms={roomSummaries}
            coverImage={property.image}
            stayDuration={stayDuration}
            supportsMonthlyStay={detail.supports_monthly_stay !== false}
            supportsShortStay={Boolean(detail.supports_short_stay)}
            onStayDurationChange={handleStayDurationSwitch}
            onBook={(room) => {
              if (stayDuration === "Short Stay") {
                openBookingDialog("Short Stay", room.sharing);
              } else {
                void submitBooking(room.sharing, room.title, "", { duration: "Monthly Stay" });
              }
            }}
          />
        )}
        {activeTab === "Food Menu" && (
          <WeeklyMenu menu={menuDays} foodNote={foodNote} mealTimings={mealTimings} />
        )}
        {activeTab === "Photos" && <GalleryGrid photos={photos} onSelect={setLightbox} />}
        {activeTab === "Reviews" && (
          <ReviewList
            hostelId={detail.id}
            reviews={reviews}
            averageRating={reviewsQuery.data?.average_rating ?? property.rating}
            reviewCount={reviewsQuery.data?.review_count ?? property.reviews}
            canSubmitReview={Boolean(user?.role === "resident" && !ownerPreviewActive)}
          />
        )}
      </div>

      {bookingModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-primary/70 p-4 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Submit booking enquiry"
          onClick={() => setBookingModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-lg border border-border bg-card p-6 shadow-soft max-h-[85vh] overflow-y-auto flex flex-col"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-border pb-3 shrink-0">
              <h2 className="text-lg font-extrabold">Enquire about {property.name}</h2>
              <Button
                variant="outline"
                size="icon"
                aria-label="Close booking dialog"
                onClick={(event) => {
                  event.stopPropagation();
                  setBookingModalOpen(false);
                }}
              >
                <X />
              </Button>
            </div>
            <form
              className="mt-4 space-y-4 flex-1 min-h-0 flex flex-col"
              onSubmit={(event) => {
                event.preventDefault();
                if (stayDuration === "Short Stay") {
                  const chosen = shortStaySummaries.find(
                    (r) => String(r.sharing) === selectedRoomOption,
                  );
                  if (!chosen) {
                    setBookingError("Please select an available short-stay room option.");
                    return;
                  }
                  void submitBooking(chosen.sharing, chosen.title, bookingNotes, {
                    duration: "Short Stay",
                    checkIn: checkInDate,
                    checkOut: checkOutDate,
                  });
                  return;
                }
                if (selectedRoomOption === "general") {
                  void submitBooking(null, "General availability enquiry", bookingNotes, {
                    duration: "Monthly Stay",
                  });
                } else {
                  const chosen = monthlySummaries.find(
                    (r) => String(r.sharing) === selectedRoomOption,
                  );
                  void submitBooking(
                    chosen?.sharing ?? Number(selectedRoomOption),
                    chosen?.title ?? `${selectedRoomOption} sharing`,
                    bookingNotes,
                    { duration: "Monthly Stay" },
                  );
                }
              }}
            >
              {bookingError && (
                <p role="alert" className="text-sm font-semibold text-destructive">
                  {bookingError}
                </p>
              )}
              {!isAuthenticated && (
                <fieldset className="border border-border rounded-lg p-4 space-y-3">
                  <legend className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Your details (visitor enquiry)
                  </legend>
                  <label className="grid gap-1.5 text-sm font-semibold">
                    Full name
                    <Input
                      className="form-control"
                      value={guestName}
                      onChange={(event) => setGuestName(event.target.value)}
                      placeholder="Your full name"
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm font-semibold">
                    Phone number
                    <Input
                      className="form-control"
                      value={guestPhone}
                      onChange={(event) => setGuestPhone(event.target.value)}
                      placeholder="Your phone number"
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm font-semibold">
                    Email address
                    <Input
                      className="form-control"
                      type="email"
                      value={guestEmail}
                      onChange={(event) => setGuestEmail(event.target.value)}
                      placeholder="you@example.com"
                    />
                  </label>
                </fieldset>
              )}
              <label className="grid gap-1.5 text-sm font-semibold">
                Stay duration
                <select
                  className="form-control"
                  value={stayDuration}
                  onChange={(event) =>
                    handleStayDurationSwitch(
                      event.target.value === "Short Stay" ? "Short Stay" : "Monthly Stay",
                    )
                  }
                >
                  {detail.supports_monthly_stay !== false && (
                    <option value="Monthly Stay">Monthly Stay</option>
                  )}
                  {detail.supports_short_stay && <option value="Short Stay">Short Stay</option>}
                </select>
              </label>

              {stayDuration === "Short Stay" ? (
                <>
                  <label className="grid gap-1.5 text-sm font-semibold">
                    Short-stay room option
                    <select
                      className="form-control"
                      required
                      value={selectedRoomOption}
                      onChange={(event) => setSelectedRoomOption(event.target.value)}
                    >
                      {shortStaySummaries.length === 0 ? (
                        <option value="">No short-stay rooms available</option>
                      ) : (
                        shortStaySummaries.map((room) => (
                          <option
                            key={room.id}
                            value={String(room.sharing)}
                            disabled={room.available <= 0}
                          >
                            {room.title} ({formatINR(room.rent)}/day · {room.available} available)
                          </option>
                        ))
                      )}
                    </select>
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="grid gap-1.5 text-sm font-semibold">
                      From Date (Check-in)
                      <Input
                        type="date"
                        name="check_in_date"
                        required
                        min={todayIso}
                        value={checkInDate}
                        onChange={(event) => {
                          setBookingError("");
                          setCheckInDate(event.target.value);
                        }}
                      />
                    </label>
                    <label className="grid gap-1.5 text-sm font-semibold">
                      To Date (Check-out)
                      <Input
                        type="date"
                        name="check_out_date"
                        required
                        min={checkInDate || todayIso}
                        value={checkOutDate}
                        onChange={(event) => {
                          setBookingError("");
                          setCheckOutDate(event.target.value);
                        }}
                      />
                    </label>
                  </div>
                  {checkInDate && checkOutDate && billableDays <= 0 && (
                    <p className="text-xs font-semibold text-destructive">
                      Check-out date must be later than check-in date.
                    </p>
                  )}
                  {selectedShortRoom && billableDays > 0 && (
                    <div className="rounded-md border border-border bg-page-tint p-3 text-xs">
                      <p className="font-bold text-foreground">Estimated short-stay cost</p>
                      <p className="mt-1 text-muted-foreground">
                        {formatINR(selectedShortRoom.rent)}/day × {billableDays}{" "}
                        {billableDays === 1 ? "billable day" : "billable days"} ={" "}
                        <strong className="text-primary">{formatINR(estimatedShortTotal)}</strong>
                      </p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Billable days = Check-out date minus Check-in date.
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <label className="grid gap-1.5 text-sm font-semibold">
                  Preferred room option
                  <select
                    className="form-control"
                    value={selectedRoomOption}
                    onChange={(event) => setSelectedRoomOption(event.target.value)}
                  >
                    {monthlySummaries.map((room) => (
                      <option key={room.id} value={String(room.sharing)}>
                        {room.title} ({formatINR(room.rent)}/month · {room.available} available)
                      </option>
                    ))}
                    <option value="general">General availability enquiry</option>
                  </select>
                </label>
              )}

              <label className="grid gap-1.5 text-sm font-semibold">
                Message or move-in timeline (optional)
                <Textarea
                  value={bookingNotes}
                  onChange={(event) => setBookingNotes(event.target.value)}
                  maxLength={500}
                  placeholder="Preferred move-in date or questions for the owner"
                />
              </label>
              <p className="text-xs text-muted-foreground">
                Submitting an enquiry requests availability confirmation from the property owner.
                Bed allocation is confirmed directly by the owner.
              </p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setBookingModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={
                    submittingBooking ||
                    (stayDuration === "Short Stay" &&
                      (shortStaySummaries.length === 0 ||
                        !selectedShortRoom ||
                        selectedShortRoom.available <= 0 ||
                        billableDays <= 0))
                  }
                >
                  {submittingBooking ? "Sending..." : "Send enquiry"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {lightbox && (
        <Lightbox
          image={lightbox.image}
          title={lightbox.title}
          category={lightbox.category}
          onClose={() => setLightbox(null)}
        />
      )}
    </main>
  );
}

function FacilityGrid({
  compact = false,
  selectedTitles,
  catalog,
}: {
  compact?: boolean;
  selectedTitles?: string[] | undefined;
  catalog?: FacilityDto[] | undefined;
}) {
  const items = catalog && catalog.length > 0 ? catalog : FACILITY_ITEMS;
  const normalizedSelected = selectedTitles
    ? new Set(selectedTitles.map(normalizeFacilityTitle))
    : null;

  return (
    <section>
      {!compact && (
        <PageIntro
          eyebrow="Everyday comforts"
          title="Thoughtful facilities, right where you need them."
          description="The essentials that make a stay easier, safer, and more comfortable."
        />
      )}
      {normalizedSelected && normalizedSelected.size === 0 && (
        <div className="mt-2 mb-4 rounded-md border border-dashed border-border bg-page-tint px-4 py-3 text-sm text-muted-foreground">
          The property owner has not enabled specific facilities yet.
        </div>
      )}
      <div className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${compact ? "mt-2" : "mt-8"}`}>
        {items.map((item, index) => {
          const Icon = getFacilityIcon(item.icon);
          const displayTitle = normalizeFacilityTitle(item.title);
          const image =
            item.icon === "food"
              ? "/images/sri-sadan-meal.png"
              : item.icon === "bed" || item.icon === "bath"
                ? "/images/sri-sadan-room.png"
                : "/images/sri-sadan-building.png";
          const included = !normalizedSelected || normalizedSelected.has(displayTitle);
          return (
            <article
              key={displayTitle || index}
              className={`flex h-full flex-col overflow-hidden rounded-lg border border-border bg-card ${!included ? "opacity-55" : ""}`}
            >
              <div className="relative aspect-[2.1] w-full shrink-0 overflow-hidden bg-muted">
                <img
                  src={image}
                  alt={displayTitle}
                  className="absolute inset-0 size-full object-cover"
                />
                <span className="absolute bottom-3 left-3 grid size-10 place-items-center rounded-md bg-background text-primary shadow-xs">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-bold text-foreground">{displayTitle}</h2>
                  {normalizedSelected && (
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-sm px-2 py-0.5 text-[11px] font-bold ${
                        included
                          ? "bg-accent text-accent-foreground"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {included && <Check className="size-3" aria-hidden="true" />}
                      {included ? "Available" : "Not included"}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.description}</p>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function HostelContextSelector({
  selectedId,
  onChange,
}: {
  selectedId: string;
  onChange: (id: string) => void;
}) {
  const hostelsQuery = useQuery({
    queryKey: ["hostels", "selector"],
    queryFn: () => listHostels({ pageSize: 50 }),
    staleTime: 60_000,
  });
  const hostels = hostelsQuery.data?.results ?? [];

  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-page-tint p-4">
      <div>
        <p className="text-sm font-bold text-foreground">View property-specific details</p>
        <p className="text-xs text-muted-foreground">
          {hostels.length > 0
            ? "Choose a verified hostel to view its live database records."
            : "No verified hostels are published yet."}
        </p>
      </div>
      <select
        className="form-control w-full sm:w-72"
        aria-label="Choose a verified hostel"
        value={selectedId}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Select a verified stay...</option>
        {hostels.map((h) => (
          <option key={h.id} value={h.id}>
            {h.name} ({h.city})
          </option>
        ))}
      </select>
    </div>
  );
}

function FacilitiesPage() {
  const [selectedHostelId, setSelectedHostelId] = useState("");
  const catalogQuery = useQuery({
    queryKey: ["facilities-catalog"],
    queryFn: getFacilitiesCatalog,
    staleTime: 60_000,
  });
  const hostelFacilitiesQuery = useQuery({
    queryKey: ["hostel", "facilities", selectedHostelId],
    queryFn: () => getHostelFacilities(selectedHostelId),
    enabled: Boolean(selectedHostelId),
  });

  const selectedTitles =
    selectedHostelId && hostelFacilitiesQuery.data
      ? hostelFacilitiesQuery.data.results.map((f) => f.title)
      : undefined;

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <FacilityGrid catalog={catalogQuery.data?.results} selectedTitles={selectedTitles} />
      <HostelContextSelector selectedId={selectedHostelId} onChange={setSelectedHostelId} />
      <div className="mt-10 rounded-lg bg-primary p-6 text-primary-foreground sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <p className="text-sm font-semibold">Know what matters before you move in</p>
            <h2 className="mt-1 text-2xl font-extrabold">Compare spaces with confidence.</h2>
          </div>
          <Button variant="secondary" asChild>
            <Link to="/verified-listings">Explore verified stays</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}

function RoomCards({
  rooms,
  coverImage,
  stayDuration = "Monthly Stay",
  supportsMonthlyStay = true,
  supportsShortStay = false,
  onStayDurationChange,
  onBook,
}: {
  rooms: RoomListingSummaryDto[];
  coverImage: string;
  stayDuration?: StayDuration;
  supportsMonthlyStay?: boolean;
  supportsShortStay?: boolean;
  onStayDurationChange?: (duration: StayDuration) => void;
  onBook: (room: RoomListingSummaryDto) => void;
}) {
  const { isAuthenticated, user } = useAuth();
  const [shareFilter, setShareFilter] = useState<number | "All">("All");
  const sharingOptions = Array.from(new Set(rooms.map((r) => r.sharing))).sort((a, b) => a - b);
  const visible = rooms.filter((room) => shareFilter === "All" || room.sharing === shareFilter);
  const isShortStay = stayDuration === "Short Stay";

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary">
            {isShortStay ? "Short stays" : "Monthly stays"}
          </p>
          <h2 className="mt-2 text-2xl font-extrabold">Rooms & sharing</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {isShortStay
              ? "Choose a short-stay room option. Prices are shown per person, per day."
              : "Choose the room size that works for you. Prices are shown per person, per month."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onStayDurationChange && (supportsMonthlyStay || supportsShortStay) && (
            <div className="flex gap-1 rounded-md bg-muted p-1">
              {supportsMonthlyStay && (
                <Button
                  size="sm"
                  variant={stayDuration === "Monthly Stay" ? "default" : "ghost"}
                  onClick={() => onStayDurationChange("Monthly Stay")}
                >
                  Monthly Stay
                </Button>
              )}
              {supportsShortStay && (
                <Button
                  size="sm"
                  variant={stayDuration === "Short Stay" ? "default" : "ghost"}
                  onClick={() => onStayDurationChange("Short Stay")}
                >
                  Short Stay
                </Button>
              )}
            </div>
          )}
          {sharingOptions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={shareFilter === "All" ? "default" : "outline"}
                onClick={() => setShareFilter("All")}
              >
                All rooms
              </Button>
              {sharingOptions.map((option) => (
                <Button
                  key={option}
                  size="sm"
                  variant={shareFilter === option ? "default" : "outline"}
                  onClick={() => setShareFilter(option)}
                >
                  {option === 2 ? "Twin sharing" : `${option} sharing`}
                </Button>
              ))}
            </div>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          {isShortStay
            ? "No short-stay room options have been configured for this property yet."
            : "Room inventory has not been published for this property yet."}
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {visible.map((room) => (
            <article
              key={room.id}
              className="overflow-hidden rounded-lg border border-border bg-card"
            >
              <img
                src={coverImage || "/images/sri-sadan-room.png"}
                alt={`${room.title} hostel room`}
                className="aspect-[1.55] w-full object-cover"
                onError={(event) => {
                  if (!event.currentTarget.dataset["fallbackApplied"]) {
                    event.currentTarget.dataset["fallbackApplied"] = "1";
                    event.currentTarget.src = "/images/sri-sadan-room.png";
                  }
                }}
              />
              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold">{room.title}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {room.sharing} beds · {room.available} available
                    </p>
                  </div>
                  <span className="rounded-sm bg-accent px-2 py-1 text-xs font-bold text-accent-foreground">
                    {room.available > 0 ? "Available" : "Full"}
                  </span>
                </div>
                {room.features.length > 0 && (
                  <ul className="mt-3 space-y-1">
                    {room.features.map((feature) => (
                      <li
                        key={feature}
                        className="flex items-center gap-2 text-xs text-muted-foreground"
                      >
                        <Check className="size-3.5 text-primary" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-4 flex items-end justify-between gap-2 border-t border-border pt-3">
                  <p>
                    <strong className="text-lg font-extrabold text-primary">
                      {room.max_rent && room.max_rent !== room.rent
                        ? `${formatINR(room.rent)}–${formatINR(room.max_rent)}`
                        : formatINR(room.rent)}
                    </strong>
                    <span className="block text-[0.68rem] text-muted-foreground">
                      {isShortStay ? "per person / day" : "per person / month"}
                    </span>
                  </p>
                  {!(
                    isAuthenticated && user?.role === "resident"
                  ) && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={isShortStay && room.available <= 0}
                      onClick={() => onBook(room)}
                    >
                      Book now
                    </Button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function RoomsPage() {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [selectedHostelId, setSelectedHostelId] = useState("");

  useEffect(() => {
    if (isAuthenticated) {
      void navigate({ to: "/verified-listings" });
    }
  }, [isAuthenticated, navigate]);

  if (isAuthenticated) return null;
  const roomsQuery = useQuery({
    queryKey: ["hostel", "rooms", selectedHostelId],
    queryFn: () => getHostelRooms(selectedHostelId),
    enabled: Boolean(selectedHostelId),
  });
  const detailQuery = useQuery({
    queryKey: ["hostel", "detail", selectedHostelId],
    queryFn: () => getHostelDetail(selectedHostelId),
    enabled: Boolean(selectedHostelId),
  });

  const handleBookFromRooms = async (room: RoomListingSummaryDto) => {
    if (!selectedHostelId) return;
    if (!isAuthenticated || !user) {
      toast("Please log in as a resident to submit a booking enquiry.");
      void navigate({
        to: "/login",
        search: { redirect: `/hostels/${selectedHostelId}` } as never,
      });
      return;
    }
    if (user.role !== "resident") {
      toast.error("Please sign in with a resident account to book.");
      return;
    }
    try {
      const res = await createBookingEnquiry({
        hostel_id: selectedHostelId,
        room_sharing: room.sharing,
        room_type: room.title,
      });
      toast.success(`Enquiry ${res.reference} sent for ${res.room_type}.`);
    } catch (err) {
      toast.error(formatApiErrorMessage(err));
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <PageIntro
        eyebrow="Rooms & sharing"
        title="The right room, at a fair monthly price."
        description="Choose a verified stay below to inspect live room sharing availability and monthly rents."
      />
      <HostelContextSelector selectedId={selectedHostelId} onChange={setSelectedHostelId} />
      <div className="mt-8">
        {!selectedHostelId ? (
          <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center">
            <p className="font-bold">Select a verified stay above to inspect its rooms</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Or browse all verified stays directly.
            </p>
            <Button variant="outline" className="mt-4" asChild>
              <Link to="/verified-listings">Browse verified listings</Link>
            </Button>
          </div>
        ) : roomsQuery.isLoading ? (
          <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />
        ) : (
          <RoomCards
            rooms={roomsQuery.data?.results ?? []}
            coverImage={detailQuery.data?.cover_image || "/images/sri-sadan-room.png"}
            onBook={(room) => void handleBookFromRooms(room)}
          />
        )}
      </div>
    </main>
  );
}

function WeeklyMenu({
  menu,
  foodNote,
  mealTimings,
}: {
  menu: FoodMenuDayDto[];
  foodNote: string;
  mealTimings: { morning: string; afternoon: string; night: string };
}) {
  const [meal, setMeal] = useState<"morning" | "afternoon" | "night">("morning");
  const labels = { morning: "Morning", afternoon: "Afternoon", night: "Night" };

  return (
    <section>
      <div className="grid gap-6 lg:grid-cols-[0.75fr_1.25fr] lg:items-stretch">
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <img
            src="/images/sri-sadan-meal.png"
            alt="Fresh Indian thali meal"
            className="aspect-[1.4] w-full object-cover"
          />
          <div className="p-5">
            <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary">
              A taste of home
            </p>
            <h2 className="mt-2 text-2xl font-extrabold">Good food, every day.</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {foodNote ||
                "A rotating homestyle menu with fresh, familiar meals served throughout the week."}
            </p>
            <p className="mt-3 text-xs font-semibold text-muted-foreground">
              Timings · Morning {mealTimings.morning || "—"} · Afternoon{" "}
              {mealTimings.afternoon || "—"} · Night {mealTimings.night || "—"}
            </p>
          </div>
        </div>
        <div className="min-w-0 rounded-lg border border-border bg-card p-4 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary">
                Monday – Sunday
              </p>
              <h2 className="mt-2 text-2xl font-extrabold">Weekly menu</h2>
            </div>
            <div
              className="flex gap-1 rounded-md bg-muted p-1"
              role="tablist"
              aria-label="Meal time"
            >
              {(Object.keys(labels) as (keyof typeof labels)[]).map((key) => (
                <Button
                  key={key}
                  size="sm"
                  variant={meal === key ? "default" : "ghost"}
                  role="tab"
                  aria-selected={meal === key}
                  onClick={() => setMeal(key)}
                >
                  {labels[key]}
                </Button>
              ))}
            </div>
          </div>
          <div className="dashboard-scrollbar mt-5 overflow-x-auto">
            <table className="w-full min-w-[450px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-[0.08em] text-muted-foreground">
                  <th className="py-3 pr-4">Day</th>
                  <th className="py-3">{labels[meal]} meal</th>
                </tr>
              </thead>
              <tbody>
                {menu.map((entry) => (
                  <tr key={entry.day} className="border-b border-border last:border-0">
                    <th className="py-4 pr-4 font-bold text-foreground">{entry.day}</th>
                    <td className="py-4 leading-6 text-muted-foreground">
                      {entry[meal] || "Not specified"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}

function FoodPage() {
  const [selectedHostelId, setSelectedHostelId] = useState("");
  const menuQuery = useQuery({
    queryKey: ["hostel", "food-menu", selectedHostelId],
    queryFn: () => getHostelFoodMenu(selectedHostelId),
    enabled: Boolean(selectedHostelId),
  });

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <PageIntro
        eyebrow="Food menu"
        title="Fresh, homestyle meals through the week."
        description="Select a verified stay to view its weekly menu and serving schedule."
      />
      <HostelContextSelector selectedId={selectedHostelId} onChange={setSelectedHostelId} />
      <div className="mt-8">
        {!selectedHostelId ? (
          <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
            Choose a verified stay above to inspect its weekly food menu.
          </div>
        ) : menuQuery.isLoading ? (
          <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />
        ) : menuQuery.data ? (
          <WeeklyMenu
            menu={menuQuery.data.menu}
            foodNote={menuQuery.data.food_note}
            mealTimings={menuQuery.data.meal_timings}
          />
        ) : null}
      </div>
    </main>
  );
}

function GalleryGrid({
  photos,
  onSelect,
}: {
  photos: HostelPhotoDto[];
  onSelect: (photo: { image: string; title: string; category: string }) => void;
}) {
  const [category, setCategory] = useState("All");
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});
  const categoryCounts = photos.reduce<Record<string, number>>((acc, item) => {
    const normalized = normalizePhotoCategory(item.category);
    acc[normalized] = (acc[normalized] ?? 0) + 1;
    return acc;
  }, {});
  const visible = photos.filter(
    (item) => category === "All" || normalizePhotoCategory(item.category) === category,
  );

  return (
    <section>
      <div
        className="flex flex-wrap gap-2"
        role="tablist"
        aria-label="Filter hostel photos by category"
      >
        {GALLERY_CATEGORIES.map((item) => {
          const count = item === "All" ? photos.length : (categoryCounts[item] ?? 0);
          const selected = category === item;
          return (
            <Button
              key={item}
              size="sm"
              role="tab"
              aria-selected={selected}
              variant={selected ? "default" : "outline"}
              onClick={() => setCategory(item)}
            >
              <span>{item}</span>
              {photos.length > 0 && (
                <span
                  className={`ml-1.5 rounded-sm px-1.5 py-0.5 text-[11px] font-bold ${
                    selected
                      ? "bg-primary-foreground/15 text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {count}
                </span>
              )}
            </Button>
          );
        })}
      </div>
      {photos.length === 0 ? (
        <div className="mt-5 rounded-lg border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          No photos uploaded for this property yet.
        </div>
      ) : visible.length === 0 ? (
        <div className="mt-5 rounded-lg border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          <p>No photos uploaded in {category} yet.</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => setCategory("All")}
          >
            Show all photos
          </Button>
        </div>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((item) => {
            const displayCategory = normalizePhotoCategory(item.category);
            const isBroken = Boolean(brokenIds[item.id]);
            return (
              <Button
                key={item.id}
                type="button"
                variant="ghost"
                disabled={isBroken}
                className="group relative h-auto w-full overflow-hidden rounded-lg border border-border bg-card p-0 text-left"
                onClick={() =>
                  onSelect({ image: item.image, title: item.title, category: displayCategory })
                }
                aria-label={`Open photo: ${item.title}`}
              >
                <div className="relative aspect-[4/3] w-full bg-muted">
                  {isBroken ? (
                    <div className="flex size-full flex-col items-center justify-center gap-2 p-4 text-center text-xs text-muted-foreground">
                      <ImageIcon className="size-7" aria-hidden="true" />
                      <span>Photo unavailable</span>
                    </div>
                  ) : (
                    <img
                      src={item.image}
                      alt={item.title}
                      className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      onError={() => setBrokenIds((prev) => ({ ...prev, [item.id]: true }))}
                    />
                  )}
                  <span className="absolute left-3 top-3 rounded-sm bg-background/95 px-2 py-0.5 text-[11px] font-bold text-foreground shadow-xs">
                    {displayCategory}
                  </span>
                </div>
                <span className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-primary/85 px-4 py-3 text-sm font-semibold text-primary-foreground">
                  <span className="truncate">{item.title}</span>
                  <ImageIcon className="size-4 shrink-0" />
                </span>
              </Button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Lightbox({
  image,
  title,
  category,
  onClose,
}: {
  image: string;
  title?: string | undefined;
  category?: string | undefined;
  onClose: () => void;
}) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-primary/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title ? `Larger photo: ${title}` : "Larger property photo"}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-5xl rounded-lg border border-border bg-card p-3 shadow-soft sm:p-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            {title && <p className="truncate text-base font-extrabold text-foreground">{title}</p>}
            {category && <p className="text-xs text-muted-foreground">{category}</p>}
          </div>
          <Button
            variant="outline"
            size="icon"
            aria-label="Close photo"
            onClick={onClose}
          >
            <X />
          </Button>
        </div>
        <img
          src={image}
          alt={title || "Expanded SRI SADAN property"}
          className="max-h-[78vh] w-full rounded-md bg-muted object-contain"
        />
      </div>
    </div>
  );
}

function PhotosPage() {
  const [selectedHostelId, setSelectedHostelId] = useState("");
  const [lightbox, setLightbox] = useState<{
    image: string;
    title?: string;
    category?: string;
  } | null>(null);

  const photosQuery = useQuery({
    queryKey: ["hostel", "photos", selectedHostelId],
    queryFn: () => getHostelPhotos(selectedHostelId),
    enabled: Boolean(selectedHostelId),
  });

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <PageIntro
        eyebrow="Photos"
        title="Take a closer look around."
        description="Select a verified stay to browse its uploaded buildings, rooms, dining spaces, security, washrooms, and common areas."
      />
      <HostelContextSelector selectedId={selectedHostelId} onChange={setSelectedHostelId} />
      <div className="mt-8">
        {!selectedHostelId ? (
          <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
            Choose a verified stay above to browse its photo gallery.
          </div>
        ) : photosQuery.isLoading ? (
          <div className="h-64 animate-pulse rounded-lg border border-border bg-muted" />
        ) : (
          <GalleryGrid
            key={selectedHostelId}
            photos={photosQuery.data?.results ?? []}
            onSelect={setLightbox}
          />
        )}
      </div>
      {lightbox && (
        <Lightbox
          image={lightbox.image}
          title={lightbox.title}
          category={lightbox.category}
          onClose={() => setLightbox(null)}
        />
      )}
    </main>
  );
}

function ReviewList({
  hostelId,
  reviews,
  averageRating,
  reviewCount,
  canSubmitReview,
}: {
  hostelId: string;
  reviews: ReviewDto[];
  averageRating: number;
  reviewCount: number;
  canSubmitReview: boolean;
}) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || comment.trim().length < 8) return;
    setSubmitting(true);
    try {
      await postHostelReview(hostelId, { rating, comment: comment.trim() });
      setComment("");
      toast.success("Thank you! Your review has been submitted for moderation.");
    } catch (err) {
      toast.error(formatApiErrorMessage(err, "Could not submit your review."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary">
            Resident voices
          </p>
          <h2 className="mt-2 text-2xl font-extrabold">Reviews from residents</h2>
        </div>
        <div className="inline-flex items-center gap-2 rounded-sm bg-accent px-3 py-2 text-sm font-bold text-accent-foreground">
          <Star className="size-4 fill-current text-brand-gold" />
          {reviewCount > 0
            ? `${averageRating.toFixed(1)} average rating (${reviewCount})`
            : "No reviews yet"}
        </div>
      </div>

      {reviews.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          No reviews yet. Published resident reviews will appear here.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {reviews.map((review) => (
            <article key={review.id} className="rounded-lg border border-border bg-card p-5">
              <div
                className="flex items-center gap-1 text-brand-gold"
                aria-label={`${review.rating} out of 5 stars`}
              >
                {Array.from({ length: review.rating }, (_, index) => (
                  <Star key={index} className="size-4 fill-current" />
                ))}
              </div>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">“{review.comment}”</p>
              <p className="mt-4 text-sm font-bold">
                {review.resident_name}
                <span className="font-normal text-muted-foreground">
                  {" "}
                  · {formatDisplayDate(review.created_at)}
                </span>
              </p>
              {review.owner_reply && (
                <div className="mt-3 rounded-md bg-page-tint p-3 text-xs text-muted-foreground">
                  <strong className="text-foreground">Owner reply:</strong> {review.owner_reply}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {canSubmitReview && (
        <form
          className="rounded-lg border border-border bg-card p-5"
          onSubmit={(event) => void handleSubmit(event)}
        >
          <h3 className="text-base font-bold">Share your experience</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Residents with a confirmed booking enquiry at this hostel may submit a review for
            moderation.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-[160px_1fr]">
            <label className="grid gap-1.5 text-sm font-semibold">
              Rating
              <select
                className="form-control"
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} star{n > 1 ? "s" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5 text-sm font-semibold">
              Your review
              <Textarea
                required
                minLength={8}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share helpful details about rooms, meals, and cleanliness"
              />
            </label>
          </div>
          <Button type="submit" variant="secondary" className="mt-4" disabled={submitting}>
            {submitting ? "Submitting..." : "Submit review"}
          </Button>
        </form>
      )}
    </section>
  );
}

function ContactPage() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError("");
    setSent(false);
    const form = event.currentTarget;
    const data = new FormData(form);
    setSubmitting(true);
    try {
      await submitContactInquiry({
        name: String(data.get("name") ?? "").trim(),
        email: String(data.get("email") ?? "").trim(),
        phone: String(data.get("phone") ?? "").trim(),
        kind: String(data.get("kind") ?? "General enquiry"),
        message: String(data.get("message") ?? "").trim(),
      });
      setSent(true);
      form.reset();
      toast.success("Your message has been sent to the SRI SADAN team.");
    } catch (err) {
      setError(formatApiErrorMessage(err, "Could not send your message."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-8 lg:py-14">
      <div>
        <PageIntro
          eyebrow="We're here to help"
          title="Get in touch with us."
          description="Tell us what you need help with and the SRI SADAN team will get back to you."
        />
        <div className="mt-8 space-y-4">
          <div className="flex gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-md bg-accent text-primary">
              <HeartHandshake className="size-5" />
            </span>
            <div>
              <p className="font-bold">Resident support</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Questions about a stay or booking? We're happy to help.
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-md bg-accent text-primary">
              <Clock3 className="size-5" />
            </span>
            <div>
              <p className="font-bold">Response time</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Our team usually responds within one working day.
              </p>
            </div>
          </div>
        </div>
      </div>
      <form
        className="space-y-4 rounded-lg border border-border bg-card p-5 shadow-soft sm:p-7"
        onSubmit={(event) => void handleSubmit(event)}
      >
        {sent && (
          <div
            role="status"
            className="rounded-md bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground"
          >
            Thanks for reaching out. Your enquiry has been received by the SRI SADAN team.
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold text-destructive">
            {error}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-semibold">
            Full name
            <Input name="name" required placeholder="Your name" autoComplete="name" />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            Email address
            <Input
              name="email"
              type="email"
              required
              placeholder="you@example.com"
              autoComplete="email"
            />
          </label>
        </div>
        <label className="grid gap-1.5 text-sm font-semibold">
          Phone number
          <Input
            name="phone"
            type="tel"
            required
            placeholder="+91 98765 43210"
            autoComplete="tel"
          />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          Inquiry type
          <select name="kind" className="form-control">
            <option>General enquiry</option>
            <option>Booking support</option>
            <option>Property listing</option>
            <option>Feedback</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          Message
          <Textarea
            name="message"
            required
            minLength={8}
            placeholder="How can we help?"
            className="min-h-32"
          />
        </label>
        <Button
          type="submit"
          variant="secondary"
          className="w-full sm:w-auto"
          disabled={submitting}
        >
          {submitting ? "Sending..." : "Send message"}
        </Button>
      </form>
    </main>
  );
}

function ListHostelPage() {
  const queryClient = useQueryClient();
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [cityChoice, setCityChoice] = useState("Hyderabad");
  const [customCity, setCustomCity] = useState("");
  const [areaChoice, setAreaChoice] = useState("");
  const [customArea, setCustomArea] = useState("");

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

  const effectiveCity = cityChoice === "__other__" ? customCity.trim() : cityChoice;
  const areasQuery = useQuery({
    queryKey: ["hostel-areas", "owner", effectiveCity],
    queryFn: () => getHostelAreas(effectiveCity, "owner"),
    enabled: Boolean(effectiveCity),
    staleTime: 60_000,
  });
  const knownAreas = areasQuery.data?.areas ?? [];

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const resolvedCity = cityChoice === "__other__" ? customCity.trim() : cityChoice;
    const resolvedLocality = areaChoice === "__other__" ? customArea.trim() : areaChoice;

    if (!resolvedCity || resolvedCity.length < 2) {
      setError("Please select or enter a valid city.");
      return;
    }
    if (!resolvedLocality || resolvedLocality.length < 2) {
      setError("Please select or enter a valid area / locality.");
      return;
    }

    setSubmitting(true);
    try {
      await applyHostelApplication({
        owner_contact_name: String(data.get("owner") ?? "").trim(),
        contact_phone: String(data.get("phone") ?? "").trim(),
        name: String(data.get("hostel") ?? "").trim(),
        city: resolvedCity,
        locality: resolvedLocality,
        accommodation_type: String(data.get("type") ?? "Co-Living") as AccommodationType,
        starting_monthly_rent: String(data.get("rent") ?? "0"),
        address: String(data.get("address") ?? "").trim(),
      });
      await queryClient.invalidateQueries({ queryKey: ["hostel-cities"] });
      await queryClient.invalidateQueries({ queryKey: ["hostel-areas"] });
      setSubmitted(true);
      form.reset();
      toast.success("Hostel submitted for physical verification.");
    } catch (err) {
      setError(formatApiErrorMessage(err, "Could not submit your hostel listing."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[0.85fr_1.15fr] lg:px-8 lg:py-14">
      <div>
        <PageIntro
          eyebrow="For property owners"
          title="List your hostel with us."
          description="Introduce your property to residents looking for a safe, comfortable, and dependable place to live."
        />
        <div className="mt-7 rounded-lg border border-border bg-page-tint p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <h2 className="font-bold">Every listing is verified</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Our team physically verifies properties before they are published. You can prepare
                rooms, meals, and photos in your owner workspace while verification is pending.
              </p>
            </div>
          </div>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">
          Already listed?{" "}
          <Link to="/owner/dashboard" className="font-bold text-primary">
            Open your owner dashboard
          </Link>
        </p>
      </div>

      <div className="rounded-lg border border-border bg-card p-5 shadow-soft sm:p-7">
        <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)}>
          {submitted && (
              <div
                role="status"
                className="rounded-md bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground"
              >
                Thank you. Your listing is awaiting physical verification.
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm font-semibold text-destructive">
                {error}
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-semibold">
                Owner name
                <Input
                  name="owner"
                  required
                  placeholder="Full name"
                  autoComplete="name"
                />
              </label>
              <label className="grid gap-1.5 text-sm font-semibold">
                Contact number
                <Input
                  name="phone"
                  required
                  type="tel"
                  pattern="[0-9\+ \(\)\-]{8,18}"
                  placeholder="+91 98765 43210"
                  autoComplete="tel"
                />
              </label>
            </div>
            <label className="grid gap-1.5 text-sm font-semibold">
              Hostel name
              <Input name="hostel" required placeholder="Your property name" />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <label className="grid gap-1.5 text-sm font-semibold">
                  City
                  <select
                    name="city"
                    className="form-control"
                    required
                    value={cityChoice}
                    onChange={(event) => {
                      const next = event.target.value;
                      setCityChoice(next);
                      setAreaChoice(next === "__other__" ? "__other__" : "");
                      setCustomArea("");
                    }}
                  >
                    {knownCities.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                    <option value="__other__">Others</option>
                  </select>
                </label>
                {cityChoice === "__other__" && (
                  <Input
                    name="custom_city"
                    required
                    value={customCity}
                    onChange={(event) => setCustomCity(event.target.value)}
                    placeholder="Enter city name"
                  />
                )}
              </div>
              <div className="grid gap-2">
                <label className="grid gap-1.5 text-sm font-semibold">
                  Area / locality
                  <select
                    name="area"
                    className="form-control"
                    required
                    value={areaChoice}
                    onChange={(event) => setAreaChoice(event.target.value)}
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
                {areaChoice === "__other__" && (
                  <Input
                    name="custom_area"
                    required
                    value={customArea}
                    onChange={(event) => setCustomArea(event.target.value)}
                    placeholder="Enter custom area / locality"
                  />
                )}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-semibold">
                Accommodation type
                <select name="type" className="form-control" defaultValue="Co-Living">
                  {ACCOMMODATION_TYPES.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-semibold">
                Starting monthly rent
                <Input name="rent" type="number" min="1" required placeholder="₹ 10,000" />
              </label>
            </div>
            <label className="grid gap-1.5 text-sm font-semibold">
              Complete address
              <Textarea
                name="address"
                required
                minLength={10}
                placeholder="Building, street, area, city and pincode"
              />
            </label>
            <Button type="submit" variant="secondary" className="w-full" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit hostel listing"}
            </Button>
          </form>
        </div>
      </main>
  );
}
