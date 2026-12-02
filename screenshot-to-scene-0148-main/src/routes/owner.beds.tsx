import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { OwnerPage } from "@/components/owner-pages";
export const Route = createFileRoute("/owner/beds")({ head: () => appHead("Beds & occupancy", "See floor-by-floor hostel bed availability and occupancy."), component: Page });
function Page() { return <OwnerPage section="beds" />; }