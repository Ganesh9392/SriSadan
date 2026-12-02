import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { SitePage } from "@/components/site-pages";
export const Route = createFileRoute("/list-your-hostel")({ head: () => appHead("List your hostel", "Share your hostel details with SRI SADAN for a physical verification review."), component: Page });
function Page() { return <SitePage page="list-hostel" />; }