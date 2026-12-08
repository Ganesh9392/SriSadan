import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, LogOut, Menu, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/brand";
import { listMyBookings } from "@/lib/api/bookings";
import { useAuth } from "@/lib/auth-context";
import { formatDisplayDate, formatINR } from "@/lib/stays-data";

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
          <Brand />
          <nav className="hidden items-center gap-7 lg:flex" aria-label="Main navigation">
            {publicLinks.map((item) => (
              <Link
                key={item.label}
                to={item.to}
                className="text-sm font-semibold text-muted-foreground transition-colors hover:text-primary"
              >
                {item.label}
              </Link>
            ))}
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
              {publicLinks.map((item) => (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-md px-3 py-3 text-sm font-semibold text-foreground hover:bg-muted"
                >
                  {item.label}
                </Link>
              ))}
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
