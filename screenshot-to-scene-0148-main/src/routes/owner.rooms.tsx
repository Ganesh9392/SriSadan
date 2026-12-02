import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { OwnerPage } from "@/components/owner-pages";
export const Route = createFileRoute("/owner/rooms")({ head: () => appHead("Rooms & floors", "Manage hostel floors, rooms, bed capacity, and monthly rent."), component: Page });
function Page() { return <OwnerPage section="rooms" />; }