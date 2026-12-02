import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { OwnerPage } from "@/components/owner-pages";
export const Route = createFileRoute("/owner/dashboard")({ head: () => appHead("Owner dashboard", "Manage occupancy, enquiries, and daily hostel operations."), component: Page });
function Page() { return <OwnerPage section="dashboard" />; }