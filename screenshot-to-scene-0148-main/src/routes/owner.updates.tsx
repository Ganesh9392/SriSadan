import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { OwnerPage } from "@/components/owner-pages";
export const Route = createFileRoute("/owner/updates")({ head: () => appHead("Weekly updates", "Share and manage notices for residents at your hostel."), component: Page });
function Page() { return <OwnerPage section="updates" />; }