import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { SitePage } from "@/components/site-pages";
export const Route = createFileRoute("/food-menu")({ head: () => appHead("Weekly food menu", "See the weekly homestyle menu served at SRI SADAN stays."), component: Page });
function Page() { return <SitePage page="food" />; }