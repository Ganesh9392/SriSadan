import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { OwnerPage } from "@/components/owner-pages";
export const Route = createFileRoute("/owner/facilities")({ head: () => appHead("Manage facilities", "Choose the facilities shown on your public hostel profile."), component: Page });
function Page() { return <OwnerPage section="facilities" />; }