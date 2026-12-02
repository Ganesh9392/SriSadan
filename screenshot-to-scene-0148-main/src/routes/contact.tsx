import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { SitePage } from "@/components/site-pages";
export const Route = createFileRoute("/contact")({ head: () => appHead("Contact SRI SADAN", "Get in touch with SRI SADAN about a stay, booking, or property enquiry."), component: Page });
function Page() { return <SitePage page="contact" />; }