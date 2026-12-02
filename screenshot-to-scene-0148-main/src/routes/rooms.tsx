import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { SitePage } from "@/components/site-pages";
export const Route = createFileRoute("/rooms")({ head: () => appHead("Rooms & sharing", "Compare hostel room sharing options and monthly prices."), component: Page });
function Page() { return <SitePage page="rooms" />; }