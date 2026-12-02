import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { OwnerPage } from "@/components/owner-pages";
export const Route = createFileRoute("/owner/profile")({ head: () => appHead("Hostel profile", "Update your hostel contact details, description, and building information."), component: Page });
function Page() { return <OwnerPage section="profile" />; }