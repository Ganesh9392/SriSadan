import { createFileRoute } from "@tanstack/react-router";
import { appHead } from "@/lib/metadata";
import { SitePage } from "@/components/site-pages";

export const Route = createFileRoute("/")({
  head: () => appHead("Find Your Stay. Feel at Home.", "Discover verified hostels and PG stays across India with SRI SADAN."),
  component: Index,
});

function Index() {
  return <SitePage page="home" />;
}
