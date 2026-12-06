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

  return (
    <article className="overflow-hidden rounded-lg border border-border bg-card shadow-soft transition-shadow hover:shadow-md">
      <div className="relative aspect-[1.55] overflow-hidden bg-muted">
        <img
          src={property.image}
          alt={`${property.name} in ${property.city}`}
          className="size-full object-cover transition-transform duration-300 hover:scale-[1.02]"
        />
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-sm bg-background/95 px-2.5 py-1.5 text-xs font-bold text-primary">
          <ShieldCheck className="size-3.5 text-brand-gold" /> Verified
        </span>
        <Button
          variant="outline"
          size="icon"
          disabled={toggling}
          className="absolute right-3 top-3 size-9 rounded-full bg-background/95"
          aria-label={saved ? "Remove from saved stays" : "Save this stay"}
          onClick={() => void handleToggleFavorite()}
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
          <p className="min-w-0">
            <strong className="text-lg font-extrabold text-primary">
              {formatINR(property.monthlyRent)}
            </strong>
            <span className="ml-1 text-xs text-muted-foreground">/ month</span>
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link to="/hostels/$id" params={{ id: property.id }}>
              View stay
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}
