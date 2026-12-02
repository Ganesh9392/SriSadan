import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { OwnerPage } from "@/components/owner-pages";
export const Route = createFileRoute("/owner/settings")({ head: () => appHead("Owner settings", "Manage demo account preferences and dashboard notifications."), component: Page });
function Page() { return <OwnerPage section="settings" />; }