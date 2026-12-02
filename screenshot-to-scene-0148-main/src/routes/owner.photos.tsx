import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { OwnerPage } from "@/components/owner-pages";
export const Route = createFileRoute("/owner/photos")({ head: () => appHead("Hostel photos", "Update the photos displayed on your hostel profile."), component: Page });
function Page() { return <OwnerPage section="photos" />; }