import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { OwnerPage } from "@/components/owner-pages";
export const Route = createFileRoute("/owner/profile")({ head: () => appHead("Hostel profile", "View your hostel basic, building, and location details."), component: Page });
function Page() { return <OwnerPage section="profile" />; }