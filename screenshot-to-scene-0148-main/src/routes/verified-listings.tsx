import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { SitePage } from "@/components/site-pages";
export const Route = createFileRoute("/verified-listings")({ head: () => appHead("Verified hostels & PGs", "Compare verified hostel and PG stays across Indian cities."), component: Page });
function Page() { return <SitePage page="listings" />; }