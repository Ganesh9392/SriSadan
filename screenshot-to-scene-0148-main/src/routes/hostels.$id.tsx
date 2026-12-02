import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { SitePage } from "@/components/site-pages";
export const Route = createFileRoute("/hostels/$id")({ head: () => appHead("Hostel details", "View rooms, amenities, photos, meals, and reviews for a verified SRI SADAN stay."), component: Page });
function Page() { const { id } = Route.useParams(); return <SitePage page="detail" propertyId={id} />; }