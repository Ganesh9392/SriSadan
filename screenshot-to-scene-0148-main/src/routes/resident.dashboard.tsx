import { createFileRoute, useLocation } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { ResidentShell, ResidentPage } from "@/components/resident-pages";

export const Route = createFileRoute("/resident/dashboard")({
  head: () =>
    appHead("Resident dashboard", "View your hostel information and bookings in read-only mode."),
  component: Page,
});
function Page() {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const section = (searchParams.get("section") as string) || "dashboard";
  return (
    <ResidentShell active={section}>
      <ResidentPage section={section} />
    </ResidentShell>
  );
}
