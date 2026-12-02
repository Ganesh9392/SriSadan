# SRI SADAN – Stays & Living: Frontend Changes Log

**Workspace:** `c:\SriSadan\screenshot-to-scene-0148-main`  
**Strategy:** Preserve all existing routes, Tailwind v4 tokens (`styles.css`), Shadcn UI components, navy/gold/white/light-blue visual identity, and responsive layouts while replacing hardcoded demo data and LocalStorage business state with typed REST API integration.

---

## 1. New Modules Added

- `src/lib/api/types.ts`: Backend DTO interfaces, frontend domain types, and deterministic adapters (`mapHostelSummaryToProperty`, `mapRoomDtoToOwnerRoom`).
- `src/lib/api/client.ts`: Centralized `fetch` HTTP client with `VITE_API_BASE_URL`, `credentials: "include"`, in-memory JWT storage, single-flight refresh rotation (`/api/v1/auth/refresh/`), CSRF token retrieval (`/api/v1/auth/csrf/` + `X-CSRFToken`), `FormData` support, blob download helper, and `ApiClientError` parsing.
- `src/lib/api/auth.ts`: Typed functions for registration, login, logout, `/me/`, email verification OTP, and password recovery.
- `src/lib/api/hostels.ts`: Typed functions for public discovery, featured stays, dynamic cities, facility catalog, hostel detail/rooms/facilities/food-menu/photos/reviews, hostel application, and persistent favourites.
- `src/lib/api/bookings.ts`: Typed functions for resident booking creation and retrieval.
- `src/lib/api/interactions.ts`: Typed function for contact enquiries.
- `src/lib/api/owner.ts`: Typed functions for all `/api/v1/owner/*` endpoints including CSV export download.
- `src/lib/auth-context.tsx`: `AuthProvider` and `useAuth()` hook restoring sessions via refresh cookie on mount, managing in-memory JWT + user state, persistent favourites, and search filter state.
- `.env.example`: Documents `VITE_API_BASE_URL`.

## 2. Modified Modules & Components

- `src/lib/demo-store.tsx`: **Removed** (eliminated `sri-sadan-demo-v1` LocalStorage persistence of users, rooms, bookings, profiles, and sample photos).
- `src/lib/stays-data.ts`: Retained reusable types, `FACILITY_ITEMS`, `ACCOMMODATION_TYPES`, `GALLERY_CATEGORIES`, and pure utilities (`filterProperties`, `formatINR`, `adjustOccupiedBeds`, `formatDisplayDate`). Removed hardcoded business arrays (`PROPERTIES`, `ROOM_LISTINGS`, `WEEKLY_MENU`, `GALLERY_ITEMS`, `SAMPLE_REVIEWS`, `CITIES`).
- `src/routes/__root.tsx`: Switched `DemoStoreProvider` to `AuthProvider`.
- `src/routes/login.tsx`, `register.tsx`, `forgot-password.tsx`, `create-password.tsx`: Updated route meta descriptions to remove `"demo"` wording.
- `src/components/account-page.tsx`:
  - Connected login, registration, email OTP verification, password recovery OTP, and grant-verified password reset to backend APIs.
  - Removed hardcoded `123456` OTP, `"demo"` footer/terms text, and non-functional social auth buttons.
- `src/components/public-shell.tsx`:
  - Displays `My enquiries` modal (for logged-in residents), `Owner dashboard` link (for owners), and `Log out` button while preserving header/footer layout.
- `src/components/search-panel.tsx`: Dynamically fetches approved hostel cities from `GET /api/v1/hostels/cities/`.
- `src/components/property-card.tsx`: Persists favourites via backend API and redirects unauthenticated guests to `/login`.
- `src/components/site-pages.tsx`:
  - Connected Home featured stays, Verified Listings (search, filter, sort, pagination, loading/error/empty states), Hostel Detail (property-specific tabs, owner preview mode via `?preview=owner`, booking modal preserving exact room sharing or general enquiry, real reviews + submission), Contact form (persisting all 5 fields including `phone`), and List Your Hostel (owner auth requirement + custom cities + full 8-field persistence).
  - Updated standalone `/facilities`, `/rooms`, `/food-menu`, `/photos` pages with an explicit verified-hostel selector (`HostelContextSelector`) so property data is never fabricated or silently defaulted.
- `src/components/owner-shell.tsx`: Enforced owner route protection (redirect unauthenticated to `/login`, block residents), displayed real verification status, respected `notifications_enabled` and real pending booking count, added real `Log out`.
- `src/components/owner-pages.tsx`:
  - Added onboarding state when an owner has not submitted a hostel yet and verification banners when `pending`/`rejected`/`suspended`.
  - Connected Dashboard, Profile (added `city`, `locality`, `accommodation_type`, `starting_monthly_rent`, `has_lift`, multipart cover upload, real preview link), Rooms & Floors (real room creation form collecting floor/number/sharing/beds/rent/features, edit rent, delete empty rooms/floors), Beds & Occupancy (atomic `+`/`-`), Facilities, Food Menu (editable 7-day meals, timings, notes), Photos (removed `Add sample`, added title/category + multipart upload), Bookings (status filter + confirm/decline), Reviews (real reviews + persistent reply), Weekly Updates, Reports (real aggregates + authenticated CSV export), and Settings (removed `Reset demo data`).

## 3. Tests Added / Updated

- `src/test/stays-data.test.ts`: Updated to use inline test fixtures instead of removed `PROPERTIES`.
- `src/test/integration.test.tsx`: Added Vitest + React Testing Library integration tests for API-backed home rendering, backend error state, login redirect, owner route protection, and exact room-sharing booking submission.
