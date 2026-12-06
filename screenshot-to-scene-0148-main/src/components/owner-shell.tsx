import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  BedDouble,
  Bell,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  House,
  Image,
  LogOut,
  Menu,
  MessageSquareText,
  Plus,
  Settings,
  Users,
  Utensils,
  Wifi,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/brand";
import { getOwnerDashboard } from "@/lib/api/owner";
import { useAuth } from "@/lib/auth-context";

const ownerNav = [
  { to: "/owner/dashboard", label: "Dashboard", icon: House },
  { to: "/owner/profile", label: "Hostel Profile", icon: Building2 },
  { to: "/owner/rooms", label: "Rooms & Floors", icon: BedDouble },
  { to: "/owner/beds", label: "Beds & Occupancy", icon: Users },
  { to: "/owner/facilities", label: "Facilities", icon: Wifi },
  { to: "/owner/food", label: "Food Menu", icon: Utensils },
  { to: "/owner/photos", label: "Hostel Photos", icon: Image },
  { to: "/owner/bookings", label: "Bookings", icon: CalendarDays },
  { to: "/owner/reviews", label: "Reviews", icon: MessageSquareText },
  { to: "/owner/updates", label: "Weekly Updates", icon: Plus },
  { to: "/owner/reports", label: "Reports", icon: ChartNoAxesCombined },
  { to: "/owner/settings", label: "Update", icon: Settings },
] as const;

const AUTH_PATHS = new Set(["/login", "/register", "/forgot-password", "/create-password"]);

export function OwnerShell({ children, active }: { children: React.ReactNode; active: string }) {
  const navigate = useNavigate();
  const { user, authReady, isAuthenticated, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    if (!authReady) return;
    if (!isAuthenticated) {
      const currentPath =
        typeof window !== "undefined" ? window.location.pathname : "/owner/dashboard";
      if (!AUTH_PATHS.has(currentPath)) {
        const redirectTarget = currentPath.startsWith("/owner") ? currentPath : "/owner/dashboard";
        void navigate({ to: "/login", search: { redirect: redirectTarget } as never });
      }
    }
  }, [authReady, isAuthenticated, navigate]);

  const dashboardQuery = useQuery({
    queryKey: ["owner", "dashboard"],
    queryFn: getOwnerDashboard,
    enabled: Boolean(authReady && user?.role === "owner" && user.has_hostel),
    retry: false,
  });

  if (!authReady || (!isAuthenticated && typeof window !== "undefined")) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page-tint px-4">
        <p className="text-sm font-semibold text-muted-foreground">Loading owner workspace...</p>
      </div>
    );
  }

  if (user && user.role !== "owner") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page-tint px-4">
        <div className="max-w-md rounded-lg border border-border bg-card p-6 text-center shadow-soft">
          <h1 className="text-xl font-extrabold">Owner access required</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account ({user.email}) is registered as a resident. Please sign in with a property
            owner account to access the owner workspace.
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

  const hostelName = dashboardQuery.data?.hostel.name || user?.full_name || "Owner workspace";
  const verificationStatus = dashboardQuery.data?.hostel.verification_status;
  const statusLabel =
    verificationStatus === "approved"
      ? "Verified owner"
      : verificationStatus === "pending"
        ? "Pending verification"
        : verificationStatus === "rejected"
          ? "Verification rejected"
          : verificationStatus === "suspended"
            ? "Listing suspended"
            : "Setup required";

  const pendingCount = dashboardQuery.data?.stats.pending_bookings_count ?? 0;
  const notificationsEnabled = user?.notifications_enabled ?? true;
  const showDot = notificationsEnabled && pendingCount > 0;
  const initials =
    (hostelName || "SS")
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "SS";

  const handleLogout = async () => {
    await logout();
    toast.success("Logged out.");
    void navigate({ to: "/login" });
  };

  return (
    <div className="min-h-screen bg-page-tint text-foreground">
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[272px] flex-col border-r border-border bg-card transition-transform lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex h-[76px] items-center justify-between border-b border-border px-5">
          <Brand />
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Close dashboard navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X />
          </Button>
        </div>
        <div className="px-5 pb-2 pt-6 text-[0.68rem] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
          Property management
        </div>
        <nav
          className="dashboard-scrollbar flex-1 space-y-1 overflow-y-auto px-3 pb-5"
          aria-label="Owner navigation"
        >
          {ownerNav.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={`flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-semibold transition-colors ${active === label ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
            >
              <Icon className="size-[18px] shrink-0" aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-border p-4">
          <div className="flex items-center gap-3 rounded-md bg-muted p-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-sm font-extrabold text-secondary-foreground">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{hostelName}</p>
              <p className="text-xs text-muted-foreground">{statusLabel}</p>
            </div>
          </div>
          <Link
            to="/"
            className="mt-3 block px-2 text-xs font-semibold text-muted-foreground hover:text-primary"
          >
            Back to SRI SADAN
          </Link>
        </div>
      </aside>
      {mobileOpen && (
        <Button
          variant="ghost"
          className="fixed inset-0 z-30 h-auto w-full rounded-none bg-primary/25 p-0 lg:hidden"
          aria-label="Close menu overlay"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <div className="min-h-screen lg:pl-[272px]">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              className="lg:hidden"
              aria-label="Open dashboard navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu />
            </Button>
            <span className="hidden text-sm font-semibold text-muted-foreground sm:block">
              Owner workspace
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Notifications"
                onClick={() => {
                  setNotificationsOpen((open) => !open);
                  setProfileOpen(false);
                }}
              >
                <Bell />
                {showDot && (
                  <span className="absolute right-2 top-2 size-2 rounded-full bg-brand-gold" />
                )}
              </Button>
              {notificationsOpen && (
                <div className="absolute right-0 top-12 z-30 w-[min(20rem,calc(100vw-2rem))] rounded-md border border-border bg-card p-4 shadow-soft">
                  <p className="font-bold">Notifications</p>
                  {notificationsEnabled ? (
                    <p className="mt-2 text-sm text-muted-foreground">
                      {pendingCount} pending booking{" "}
                      {pendingCount === 1 ? "enquiry needs" : "enquiries need"} your attention.
                    </p>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">
                      Booking notifications are muted in your update preferences.
                    </p>
                  )}
                  <Link
                    to="/owner/bookings"
                    onClick={() => setNotificationsOpen(false)}
                    className="mt-3 inline-block text-sm font-bold text-primary"
                  >
                    View bookings
                  </Link>
                </div>
              )}
            </div>
            <div className="relative">
              <Button
                variant="outline"
                className="gap-2 px-2 sm:px-3"
                aria-label="Owner profile menu"
                onClick={() => {
                  setProfileOpen((open) => !open);
                  setNotificationsOpen(false);
                }}
              >
                <span className="grid size-7 place-items-center rounded-full bg-secondary text-xs font-extrabold text-secondary-foreground">
                  {initials}
                </span>
                <span className="hidden max-w-32 truncate text-sm font-semibold sm:block">
                  {hostelName}
                </span>
                <ChevronDown className="size-4" />
              </Button>
              {profileOpen && (
                <div className="absolute right-0 top-12 z-30 w-48 rounded-md border border-border bg-card p-2 shadow-soft">
                  <Link
                    to="/owner/profile"
                    onClick={() => setProfileOpen(false)}
                    className="block rounded-sm px-3 py-2 text-sm hover:bg-muted"
                  >
                    Hostel Profile
                  </Link>
                  <Link
                    to="/owner/settings"
                    onClick={() => setProfileOpen(false)}
                    className="block rounded-sm px-3 py-2 text-sm hover:bg-muted"
                  >
                    Update
                  </Link>
                  <Link
                    to="/"
                    onClick={() => setProfileOpen(false)}
                    className="block rounded-sm px-3 py-2 text-sm hover:bg-muted"
                  >
                    Public website
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      void handleLogout();
                    }}
                    className="flex w-full items-center gap-2 rounded-sm px-3 py-2 text-left text-sm text-destructive hover:bg-muted"
                  >
                    <LogOut className="size-4" /> Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1500px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
          {children}
        </main>
      </div>
    </div>
  );
}
