import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { SitePage } from "@/components/site-pages";
export const Route = createFileRoute("/photos")({ head: () => appHead("Stay photos", "Browse verified SRI SADAN hostel buildings, rooms, dining areas, and shared spaces."), component: Page });
function Page() { return <SitePage page="photos" />; }