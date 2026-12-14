import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  CalendarDays,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/brand";
import { listHostels } from "@/lib/api/hostels";
import { listMyBookings } from "@/lib/api/bookings";
import { useAuth } from "@/lib/auth-context";
import { formatDisplayDate, formatINR } from "@/lib/stays-data";
import type { HostelSummaryDto } from "@/lib/api/types";

const publicLinks = [
  { to: "/", label: "Home" },
  { to: "/verified-listings", label: "Verified Listings" },
  { to: "/rooms", label: "Best Prices" },
  { to: "/contact", label: "Contact Us" },
] as const;

export function PublicShell({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [enquiriesOpen, setEnquiriesOpen] = useState(false);
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();

  useEffect(() => {
    if (isAuthenticated && user?.role === "resident") {
      void navigate({ to: "/resident/dashboard" });
    }
  }, [isAuthenticated, user, navigate]);

  const myBookingsQuery = useQuery({
    queryKey: ["my-bookings", user?.id],
    queryFn: () => listMyBookings(1),
    enabled: Boolean(enquiriesOpen && user?.role === "resident"),
  });

  const handleLogout = async () => {
    await logout();
    setEnquiriesOpen(false);
    setMenuOpen(false);
    toast.success("Signed out.");
    void navigate({ to: "/" });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="relative z-20 border-b border-border bg-background">
          <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-5 px-4 sm:px-6 lg:px-8">
            {isAuthenticated && user?.role === "resident" ? (
              <Link
                to="/resident/dashboard"
                onClick={() => setMenuOpen(false)}
                className="inline-flex min-w-0 items-center gap-3 cursor-pointer hover:opacity-80 transition-opacity"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
                  <Building2 className="size-6" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-extrabold leading-tight text-primary">
                    SRI SADAN
                  </span>
                  <span className="block text-[0.64rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                    Stays & Living
                  </span>
                </span>
              </Link>
            ) : (
              <Brand />
            )}
          <nav className="hidden items-center gap-7 lg:flex" aria-label="Main navigation">
            {publicLinks.map((item) => {
              if (isAuthenticated && user?.role === "resident") {
                if (item.label === "Verified Listings" || item.label === "Contact Us") {
                  return null;
                }
              }
              if (item.label === "Best Prices") {
                return isAuthenticated ? null : <BestPricesTrigger key={item.label} />;
              }
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className="text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="hidden items-center gap-3 lg:flex">
            {isAuthenticated && user ? (
              <>
                {user.role === "owner" ? (
                  <Button variant="ghost" asChild>
                    <Link to="/owner/dashboard">Owner dashboard</Link>
                  </Button>
                ) : (
                  <Button variant="ghost" className="gap-2" onClick={() => setEnquiriesOpen(true)}>
                    <CalendarDays className="size-4" /> My enquiries
                  </Button>
                )}
                <Button variant="outline" className="gap-2" onClick={() => void handleLogout()}>
                  <LogOut className="size-4" /> Log out
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" asChild>
                  <Link to="/login">Log in</Link>
                </Button>
                <Button variant="secondary" asChild>
                  <Link to="/list-your-hostel">List your hostel</Link>
                </Button>
              </>
            )}
          </div>
          <Button
            variant="outline"
            size="icon"
            className="lg:hidden"
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X /> : <Menu />}
          </Button>
        </div>
        {menuOpen && (
          <nav
            className="absolute left-0 right-0 top-full border-b border-border bg-background px-5 py-4 shadow-soft lg:hidden"
            aria-label="Mobile navigation"
          >
            <div className="mx-auto flex max-w-7xl flex-col gap-1">
              {publicLinks.map((item) => {
                if (isAuthenticated && user?.role === "resident") {
                  if (item.label === "Verified Listings" || item.label === "Contact Us") {
                    return null;
                  }
                }
                if (item.label === "Best Prices") {
                  return isAuthenticated ? null : <BestPricesTrigger key={item.label} />;
                }
                return (
                  <Link
                    key={item.label}
                    to={item.to}
                    onClick={() => setMenuOpen(false)}
                    className="rounded-md px-3 py-3 text-sm font-semibold text-foreground hover:bg-muted"
                  >
                    {item.label}
                  </Link>
                );
              })}
              {isAuthenticated && user ? (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {user.role === "owner" ? (
                    <Button variant="outline" asChild>
                      <Link to="/owner/dashboard" onClick={() => setMenuOpen(false)}>
                        Owner dashboard
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setMenuOpen(false);
                        setEnquiriesOpen(true);
                      }}
                    >
                      My enquiries
                    </Button>
                  )}
                  <Button variant="secondary" onClick={() => void handleLogout()}>
                    Log out
                  </Button>
                </div>
              ) : (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Button variant="outline" asChild>
                    <Link to="/login" onClick={() => setMenuOpen(false)}>
                      Log in
                    </Link>
                  </Button>
                  <Button variant="secondary" asChild>
                    <Link to="/list-your-hostel" onClick={() => setMenuOpen(false)}>
                      List your hostel
                    </Link>
                  </Button>
                </div>
              )}
            </div>
          </nav>
        )}
      </header>
      {children}
      {enquiriesOpen && user?.role === "resident" && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-primary/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="My booking enquiries"
        >
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-border bg-card p-6 shadow-soft">
            <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
              <div>
                <h2 className="text-xl font-extrabold">My booking enquiries</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Signed in as {user.full_name} ({user.email})
                </p>
              </div>
              <Button
                variant="outline"
                size="icon"
                aria-label="Close enquiries"
                onClick={() => setEnquiriesOpen(false)}
              >
                <X />
              </Button>
            </div>
            <div className="mt-4 space-y-3">
              {myBookingsQuery.isLoading && (
                <p className="text-sm text-muted-foreground">Loading your enquiries...</p>
              )}
              {myBookingsQuery.isError && (
                <p className="text-sm text-destructive">Could not load your enquiries right now.</p>
              )}
              {myBookingsQuery.data && myBookingsQuery.data.results.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  You have not submitted any booking enquiries yet.
                </p>
              )}
              {myBookingsQuery.data?.results.map((booking) => (
                <article key={booking.id} className="rounded-md border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-foreground">{booking.hostel_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {booking.reference} · {booking.room_type}
                        {booking.stay_duration ? ` · ${booking.stay_duration}` : ""} ·{" "}
                        {formatDisplayDate(booking.created_at)}
                      </p>
                      {booking.stay_duration === "Short Stay" &&
                        booking.check_in_date &&
                        booking.check_out_date && (
                          <p className="mt-1 text-xs font-medium text-foreground">
                            {formatDisplayDate(booking.check_in_date)} →{" "}
                            {formatDisplayDate(booking.check_out_date)}
                            {booking.billable_days
                              ? ` (${booking.billable_days} ${booking.billable_days === 1 ? "day" : "days"})`
                              : ""}
                            {booking.estimated_total
                              ? ` · Est. ${formatINR(booking.estimated_total)}`
                              : ""}
                          </p>
                        )}
                    </div>
                    <span className="rounded-sm bg-accent px-2.5 py-1 text-xs font-bold capitalize text-accent-foreground">
                      {booking.status}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}
      <footer className="mt-20 border-t border-border bg-page-tint">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr] lg:px-8">
          <div className="space-y-4">
            <Brand />
            <p className="max-w-sm text-sm leading-6 text-muted-foreground">
              Find a verified place to stay, settle in, and feel at home wherever life takes you.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-bold text-foreground">Explore</h2>
            <div className="mt-4 flex flex-col gap-3 text-sm text-muted-foreground">
              <Link to="/verified-listings" className="hover:text-primary">
                Verified listings
              </Link>
              <Link to="/facilities" className="hover:text-primary">
                Facilities
              </Link>
              <Link to="/food-menu" className="hover:text-primary">
                Food menu
              </Link>
            </div>
          </div>
          <div>
            <h2 className="text-sm font-bold text-foreground">For residents & owners</h2>
            <div className="mt-4 flex flex-col gap-3 text-sm text-muted-foreground">
              <Link to="/contact" className="hover:text-primary">
                Contact us
              </Link>
              <Link to="/list-your-hostel" className="hover:text-primary">
                List your hostel
              </Link>
              <Link to="/owner/dashboard" className="hover:text-primary">
                Owner dashboard
              </Link>
            </div>
          </div>
        </div>
        <div className="border-t border-border py-4 text-center text-xs text-muted-foreground">
          © 2026 SRI SADAN – Stays & Living. Find Your Stay. Feel at Home.
        </div>
      </footer>
    </div>
  );
}

function BestPricesTrigger() {
  const navigate = useNavigate();
  const {
    setPriceFilters,
    resetPriceFilters,
    maxMonthlyRent,
    maxDailyRent,
  } = useAuth();
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [maxMonthly, setMaxMonthly] = useState(maxMonthlyRent ?? 0);
  const [maxDaily, setMaxDaily] = useState(maxDailyRent ?? 0);
  const [sliderMinMonthly, setSliderMinMonthly] = useState(0);
  const [sliderMaxMonthly, setSliderMaxMonthly] = useState(0);
  const [sliderMinDaily, setSliderMinDaily] = useState(0);
  const [sliderMaxDaily, setSliderMaxDaily] = useState(0);
  const [boundariesLoaded, setBoundariesLoaded] = useState(false);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCloseTimeout = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  };

  const scheduleClose = () => {
    clearCloseTimeout();
    closeTimeoutRef.current = setTimeout(() => setOpen(false), 120);
  };

  const listingsQuery = useQuery({
    queryKey: ["best-prices", "boundaries"],
    queryFn: async () => {
      const res = await listHostels({ page: 1, pageSize: 1000 });
      return res.results;
    },
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    if (!listingsQuery.data || boundariesLoaded) return;
    const listings = listingsQuery.data;
    const monthlyRents = listings
      .map((h) => Number(h.monthly_rent))
      .filter((r) => r > 0);
    const dailyRents = listings
      .map((h) => Number(h.daily_rent ?? 0))
      .filter((r) => r > 0);
    const weeklyRents = dailyRents.map((d) => d * 7);

    if (monthlyRents.length > 0) {
      const minM = Math.min(...monthlyRents);
      const maxM = Math.max(...monthlyRents);
      setSliderMinMonthly(minM);
      setSliderMaxMonthly(maxM);
      setMaxMonthly(maxMonthlyRent ?? maxM);
    }
    if (weeklyRents.length > 0) {
      const minD = Math.min(...weeklyRents);
      const maxD = Math.max(...weeklyRents);
      setSliderMinDaily(minD);
      setSliderMaxDaily(maxD);
      setMaxDaily(maxDailyRent ?? maxD);
    }
    setBoundariesLoaded(true);
  }, [listingsQuery.data, boundariesLoaded, maxMonthlyRent, maxDailyRent]);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 1024);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      const triggerElement = document.querySelector('[data-best-prices-trigger]');
      const dropdownElement = document.querySelector('[data-best-prices-dropdown]');
      const clickedInside =
        triggerElement?.contains(target) ?? dropdownElement?.contains(target) ?? false;
      if (!clickedInside) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const handleApply = () => {
    setPriceFilters(null, maxMonthly || null, null, maxDaily || null);
    setOpen(false);
    void navigate({ to: "/verified-listings" });
  };

  const handleReset = () => {
    setMaxMonthly(boundariesLoaded ? sliderMaxMonthly : 0);
    setMaxDaily(boundariesLoaded ? sliderMaxDaily : 0);
    resetPriceFilters();
    setOpen(false);
  };

  const toggle = (event: React.MouseEvent) => {
    event.stopPropagation();
    setOpen((current) => !current);
  };

  const stopPropagation = (event: React.TouchEvent | React.PointerEvent | React.MouseEvent) => {
    event.stopPropagation();
  };

  return (
    <div
      data-best-prices-trigger
      className="relative group inline-block"
      onPointerEnter={() => { if (!isMobile) { clearCloseTimeout(); setOpen(true); } }}
      onPointerLeave={scheduleClose}
    >
      <button
        type="button"
        onPointerDown={stopPropagation}
        onTouchStart={stopPropagation}
        onClick={toggle}
        className="text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"
      >
        Best Prices
      </button>
      {open && (
        <div
          data-best-prices-dropdown
          className={`
            z-50 rounded-lg border border-border bg-card p-4 shadow-soft
            ${isMobile
              ? "fixed top-[84px] left-1/2 -translate-x-1/2 w-[calc(100%-1rem)] max-w-[340px]"
              : "absolute top-full left-0 mt-0 w-[340px] max-w-[calc(100vw-2rem)]"}
          `}
          onPointerEnter={clearCloseTimeout}
          onPointerLeave={scheduleClose}
          onTouchStart={stopPropagation}
          onPointerDown={stopPropagation}
        >
          <div className="space-y-4">
            <div>
              <p className="text-xs font-bold text-muted-foreground uppercase">
                Monthly Stay Cost (₹/month)
              </p>
              <div className="space-y-2">
                <div className="flex items-end justify-between gap-2">
                  <span className="text-[10px] text-muted-foreground">₹{sliderMinMonthly}</span>
                  <span className="text-[10px] font-semibold text-foreground">
                    ₹{maxMonthly}/month
                  </span>
                </div>
                <input
                  type="range"
                  min={sliderMinMonthly}
                  max={sliderMaxMonthly}
                  value={maxMonthly}
                  onChange={(event) => setMaxMonthly(Number(event.target.value))}
                  disabled={!boundariesLoaded || sliderMaxMonthly <= sliderMinMonthly}
                  onTouchStart={stopPropagation}
                  onPointerDown={stopPropagation}
                  className="w-full accent-primary h-2"
                />
              </div>
            </div>
            <div>
              <p className="text-xs font-bold text-muted-foreground uppercase">
                Weekly Stay Cost (₹/week)
              </p>
              <div className="space-y-2">
                <div className="flex items-end justify-between gap-2">
                  <span className="text-[10px] text-muted-foreground">₹{sliderMinDaily}</span>
                  <span className="text-[10px] font-semibold text-foreground">
                    ₹{maxDaily}/week
                  </span>
                </div>
                <input
                  type="range"
                  min={sliderMinDaily}
                  max={sliderMaxDaily}
                  value={maxDaily}
                  onChange={(event) => setMaxDaily(Number(event.target.value))}
                  disabled={!boundariesLoaded || sliderMaxDaily <= sliderMinDaily}
                  onTouchStart={stopPropagation}
                  onPointerDown={stopPropagation}
                  className="w-full accent-primary h-2"
                />
              </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Button type="button" variant="secondary" onClick={handleApply} className="w-full">
                Apply
              </Button>
              <Button type="button" variant="outline" onClick={handleReset} className="w-full">
                Reset
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
