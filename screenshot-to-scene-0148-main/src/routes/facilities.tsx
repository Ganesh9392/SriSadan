import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { SitePage } from "@/components/site-pages";
export const Route = createFileRoute("/facilities")({ head: () => appHead("Stay facilities", "Explore the comforts and practical facilities available at SRI SADAN stays."), component: Page });
function Page() { return <SitePage page="facilities" />; }