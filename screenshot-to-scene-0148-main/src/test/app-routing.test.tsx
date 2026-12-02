import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it("matches the public discovery and owner management pages", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const paths = [
      "/verified-listings",
      "/hostels/palm-residency",
      "/facilities",
      "/rooms",
      "/food-menu",
      "/photos",
      "/contact",
      "/list-your-hostel",
      "/login",
      "/register",
      "/forgot-password",
      "/create-password",
      "/owner/dashboard",
      "/owner/profile",
      "/owner/rooms",
      "/owner/beds",
      "/owner/facilities",
      "/owner/food",
      "/owner/photos",
      "/owner/bookings",
      "/owner/reviews",
      "/owner/updates",
      "/owner/reports",
      "/owner/settings",
    ];

    for (const path of paths) {
      const matches = router.matchRoutes(path);
      expect(matches.at(-1)?.routeId, path).not.toBe(rootRouteId);
    }
  });
});
