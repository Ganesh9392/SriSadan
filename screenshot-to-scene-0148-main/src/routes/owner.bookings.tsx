import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { OwnerPage } from "@/components/owner-pages";
export const Route = createFileRoute("/owner/bookings")({ head: () => appHead("Bookings & enquiries", "Review and update resident booking enquiries."), component: Page });
function Page() { return <OwnerPage section="bookings" />; }