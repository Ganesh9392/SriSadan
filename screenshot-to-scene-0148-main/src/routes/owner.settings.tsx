import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { OwnerPage } from "@/components/owner-pages";
export const Route = createFileRoute("/owner/settings")({ head: () => appHead("Update", "Update your hostel details, features, photos, and workspace preferences."), component: Page });
function Page() { return <OwnerPage section="settings" />; }