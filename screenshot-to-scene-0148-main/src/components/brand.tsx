import { Building2 } from "lucide-react";
import { Link } from "@tanstack/react-router";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="inline-flex min-w-0 items-center gap-3" aria-label="SRI SADAN home">
      <span className="grid size-11 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
        <Building2 className="size-6" aria-hidden="true" />
      </span>
      {!compact && (
        <span className="min-w-0">
          <span className="block truncate text-sm font-extrabold leading-tight text-primary">SRI SADAN</span>
          <span className="block text-[0.64rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Stays & Living</span>
        </span>
      )}
    </Link>
  );
}