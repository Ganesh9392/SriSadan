import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { OwnerPage } from "@/components/owner-pages";
export const Route = createFileRoute("/owner/reports")({ head: () => appHead("Hostel reports", "Review occupancy and booking reports for your property."), component: Page });
function Page() { return <OwnerPage section="reports" />; }