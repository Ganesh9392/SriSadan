import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { OwnerPage } from "@/components/owner-pages";
export const Route = createFileRoute("/owner/food")({ head: () => appHead("Food menu management", "Manage the meal notes and weekly food menu for residents."), component: Page });
function Page() { return <OwnerPage section="food" />; }