import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { OwnerPage } from "@/components/owner-pages";
export const Route = createFileRoute("/owner/reviews")({ head: () => appHead("Resident reviews", "Review feedback from residents across SRI SADAN stays."), component: Page });
function Page() { return <OwnerPage section="reviews" />; }