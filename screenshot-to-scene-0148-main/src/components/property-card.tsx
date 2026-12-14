import { useState } from "react";
import { Heart, MapPin, ShieldCheck, Star } from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatApiErrorMessage } from "@/lib/api/client";
import { useAuth } from "@/lib/auth-context";
import { formatINR, normalizeFacilityTitle, type Property } from "@/lib/stays-data";

export function PropertyCard({ property }: { property: Property }) {
  const navigate = useNavigate();
  const { isAuthenticated, favoriteIds, toggleFavorite } = useAuth();
  const [toggling, setToggling] = useState(false);
  const saved = favoriteIds.includes(property.id);

  const handleToggleFavorite = async () => {
    if (!isAuthenticated) {
      toast("Please log in to save stays to your favourites.");
      void navigate({ to: "/login", search: { redirect: `/hostels/${property.id}` } as never });
      return;
    }
    if (toggling) return;
    setToggling(true);
    try {
      const nextSaved = await toggleFavorite(property.id);
      toast.success(nextSaved ? "Saved to your favourites." : "Removed from saved stays.");
    } catch (err) {
      toast.error(formatApiErrorMessage(err, "Could not update saved stays."));
    } finally {
      setToggling(false);
    }
  };

  const handleCardClick = (event: React.MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest("a, button")) return;
    void navigate({ to: "/hostels/$id", params: { id: property.id } });
  };

  return (
    <article
      className="relative cursor-pointer overflow-hidden rounded-lg border border-border bg-card shadow-soft transition-shadow hover:shadow-md"
      onClick={handleCardClick}
    >
      <div className="relative aspect-[1.55] overflow-hidden bg-muted">
        <img
          key={property.image}
          src={property.image}
          alt={`${property.name} in ${property.city}`}
          className="size-full object-cover transition-transform duration-300 hover:scale-[1.02]"
          onError={(event) => {
            if (!event.currentTarget.dataset["fallbackApplied"]) {
              event.currentTarget.dataset["fallbackApplied"] = "1";
              event.currentTarget.src = "/images/sri-sadan-building.png";
            }
          }}
        />
        <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-sm bg-background/95 px-2.5 py-1.5 text-xs font-bold text-primary">
          <ShieldCheck className="size-3.5 text-brand-gold" /> Verified
        </span>
        <Button
          variant="outline"
          size="icon"
          disabled={toggling}
          className="absolute right-3 top-3 z-10 size-9 rounded-full bg-background/95"
          aria-label={saved ? "Remove from saved stays" : "Save this stay"}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void handleToggleFavorite();
          }}
        >
          <Heart className={saved ? "fill-current text-destructive" : ""} />
        </Button>
      </div>
      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-lg font-bold text-foreground">{property.name}</h3>
            <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="size-4 shrink-0" />
              {property.locality}, {property.city}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-accent px-2 py-1 text-sm font-bold text-accent-foreground">
            <Star className="size-3.5 fill-current text-brand-gold" />
            {property.reviews > 0 ? property.rating.toFixed(1) : "New"}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {property.facilities.slice(0, 3).map((facility) => {
            const label = normalizeFacilityTitle(facility);
            return (
              <span
                key={label}
                className="rounded-sm bg-muted px-2 py-1 text-xs text-muted-foreground"
              >
                {label}
              </span>
            );
          })}
        </div>
        <div className="flex items-end justify-between gap-3 border-t border-border pt-3">
          <div className="min-w-0">
            <strong className="block text-lg font-extrabold text-primary">
              {formatINR(property.monthlyRent)}/month
            </strong>
            {property.dailyRent != null && property.supportsShortStay ? (
              <span className="block text-xs text-muted-foreground">
                {formatINR(property.dailyRent)}/day
              </span>
            ) : null}
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link
              to="/hostels/$id"
              params={{ id: property.id }}
              className="after:absolute after:inset-0 after:content-['']"
            >
              View stay
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}
