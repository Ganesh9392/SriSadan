# SRI SADAN – Stays & Living: Frontend Audit

**Audit Date:** 2026-12-02  
**Frontend Workspace:** `c:\SriSadan\screenshot-to-scene-0148-main`  
**Framework:** React 19.2, TypeScript 5.9, TanStack Start 1.168, TanStack Router 1.170, TanStack Query 5.101, Tailwind CSS v4, Shadcn UI / Radix, Vite 8.1, Nitro 3.0.

---

## 1. Baseline Verification Results (Pre-Modification)

Executed inside `c:\SriSadan\screenshot-to-scene-0148-main` after `bun install`:

| Check | Command | Result | Notes |
|---|---|---|---|
| Unit & Routing Tests | `bun run test` (`vitest run`) | **PASSED** (2 files, 5 tests) | `stays-data.test.ts` (3), `app-routing.test.tsx` (2) |
| TypeScript Check | `bunx tsc --noEmit` | **PASSED** (exit code 0) | Zero type errors |
| Production Build | `bun run build` (`vite build`) | **PASSED** | Nitro generates SSR bundle `.output/server/index.mjs` and `.output/public` |
| Linter | `bun run lint` (`eslint .`) | **FAILED** (pre-existing) | Prettier formatting rules (`prettier/prettier`) fail on compact single-line JSX across pre-existing files (`account-page.tsx`, `site-pages.tsx`, `owner-pages.tsx`, `owner-shell.tsx`, etc.) |

---

## 2. Complete Inventory of Existing Routes (26 File Routes)

All routes defined in `src/routes/` and compiled into `src/routeTree.gen.ts`:

| # | Route | Source Route File | Component | Access Scope |
|---|---|---|---|---|
| 1 | `/` | `src/routes/index.tsx` | `SitePage(page="home")` | Public |
| 2 | `/verified-listings` | `src/routes/verified-listings.tsx` | `SitePage(page="listings")` | Public |
| 3 | `/hostels/$id` | `src/routes/hostels.$id.tsx` | `SitePage(page="detail", propertyId)` | Public |
| 4 | `/facilities` | `src/routes/facilities.tsx` | `SitePage(page="facilities")` | Public |
| 5 | `/rooms` | `src/routes/rooms.tsx` | `SitePage(page="rooms")` | Public |
| 6 | `/food-menu` | `src/routes/food-menu.tsx` | `SitePage(page="food")` | Public |
| 7 | `/photos` | `src/routes/photos.tsx` | `SitePage(page="photos")` | Public |
| 8 | `/contact` | `src/routes/contact.tsx` | `SitePage(page="contact")` | Public |
| 9 | `/list-your-hostel` | `src/routes/list-your-hostel.tsx` | `SitePage(page="list-hostel")` | Public (Auth Owner Required on Backend) |
| 10 | `/login` | `src/routes/login.tsx` | `AccountPage(mode="login")` | Public (Unauthenticated) |
| 11 | `/register` | `src/routes/register.tsx` | `AccountPage(mode="register")` | Public (Unauthenticated) |
| 12 | `/forgot-password` | `src/routes/forgot-password.tsx` | `AccountPage(mode="forgot")` | Public |
| 13 | `/create-password` | `src/routes/create-password.tsx` | `AccountPage(mode="create-password")` | Reset-Authorized |
| 14 | `/owner/dashboard` | `src/routes/owner.dashboard.tsx` | `OwnerPage(section="dashboard")` | Owner Only |
| 15 | `/owner/profile` | `src/routes/owner.profile.tsx` | `OwnerPage(section="profile")` | Owner Only |
| 16 | `/owner/rooms` | `src/routes/owner.rooms.tsx` | `OwnerPage(section="rooms")` | Owner Only |
| 17 | `/owner/beds` | `src/routes/owner.beds.tsx` | `OwnerPage(section="beds")` | Owner Only |
| 18 | `/owner/facilities` | `src/routes/owner.facilities.tsx` | `OwnerPage(section="facilities")` | Owner Only |
| 19 | `/owner/food` | `src/routes/owner.food.tsx` | `OwnerPage(section="food")` | Owner Only |
| 20 | `/owner/photos` | `src/routes/owner.photos.tsx` | `OwnerPage(section="photos")` | Owner Only |
| 21 | `/owner/bookings` | `src/routes/owner.bookings.tsx` | `OwnerPage(section="bookings")` | Owner Only |
| 22 | `/owner/reviews` | `src/routes/owner.reviews.tsx` | `OwnerPage(section="reviews")` | Owner Only |
| 23 | `/owner/updates` | `src/routes/owner.updates.tsx` | `OwnerPage(section="updates")` | Owner Only |
| 24 | `/owner/reports` | `src/routes/owner.reports.tsx` | `OwnerPage(section="reports")` | Owner Only |
| 25 | `/owner/settings` | `src/routes/owner.settings.tsx` | `OwnerPage(section="settings")` | Owner Only |

---

## 3. TypeScript Interfaces & Types

Defined in `src/lib/stays-data.ts` and `src/lib/demo-store.tsx`:

1. `AccommodationType = "Boys" | "Girls" | "Co-Living"`
2. `Property`: `{ id, name, city, locality, accommodation, rating, reviews, monthlyRent, rooms, floors, beds, availableBeds, lift, image, description, facilities }`
3. `RoomListing`: `{ id, title, sharing, rent, image, available, features }`
4. `DemoBooking`: `{ id, guest, property, roomType, date, status: "Pending" | "Confirmed" | "Cancelled" }`
5. `OwnerRoom`: `{ id, floor, number, sharing, totalBeds, filledBeds, monthlyRent }`
6. `OwnerProfile`: `{ name, phone, email, address, description, state, district, pincode, coverImage }`
7. `AppState`: `{ user, favorites, searchCity, searchType, bookings, rooms, floors, profile, selectedFacilities, galleryPhotos, foodNote, updates, notificationsEnabled, inquiries, listingRequests }`

---

## 4. Hardcoded Business Data & LocalStorage Dependencies

### Hardcoded Business Constants (`src/lib/stays-data.ts`)
- `PROPERTIES`: 6 sample hostels (Bengaluru, Hyderabad, Pune, Chennai, Delhi).
- `CITIES`: `["Bengaluru", "Hyderabad", "Pune", "Chennai", "Delhi", "Mumbai"]`.
- `ACCOMMODATION_TYPES`: `["Boys", "Girls", "Co-Living"]`.
- `FACILITY_ITEMS`: 9 canonical facilities with title, description, and icon key.
- `ROOM_LISTINGS`: 4 sample sharing tiers (`2`, `4`, `5`, `6` sharing).
- `WEEKLY_MENU`: 7 days (Monday–Sunday) sample menu.
- `GALLERY_ITEMS`: 6 sample gallery photos across 6 categories (`Hostel Building`, `Rooms`, `Dining Area`, `Balcony`, `Hall`, `Others`).
- `SAMPLE_REVIEWS`: 3 static reviews.

### LocalStorage Operations (`src/lib/demo-store.tsx` & `src/components/owner-pages.tsx`)
- `window.localStorage.getItem("sri-sadan-demo-v1")` on mount inside `DemoStoreProvider`.
- `window.localStorage.setItem("sri-sadan-demo-v1", JSON.stringify(state))` on every `state` update.
- `window.localStorage.removeItem("sri-sadan-demo-v1")` in `SettingsPage` ("Reset demo data").

---

## 5. Forms, Inputs, Buttons, Validation Rules & Simulated Operations

### A. Authentication (`src/components/account-page.tsx`)
- **Login (`/login`)**:
  - Fields: `identity` (required), `password` (required, `minLength=8`), `remember` (checkbox), `role` (`resident` | `owner`).
  - Buttons: `Log in`, Show/Hide password toggle, `Google` (fake toast), `Facebook` (fake toast), links to `/forgot-password`, `/register`.
  - Current bug/simulation: Accepts any credentials without verification, stores fake user in `AppState`/LocalStorage, shows `"Demo sign-in complete."`.
- **Register (`/register`)**:
  - Fields: `name` (required), `email` (email, required), `phone` (tel, required), `role` (`resident` | `owner`), `password` (required, `minLength=8`), `confirmation` (required, `minLength=8`), terms checkbox (required).
  - Validation: `password.length >= 8`, `password === confirmation`.
  - Current bug/simulation: Saves fake user locally, never sends verification email or persists to DB.
- **Forgot Password (`/forgot-password`)**:
  - Step 1 (`send`): `identity` (required), `Send OTP` button.
  - Step 2 (`verify`): `otp` (`inputMode="numeric"`, `maxLength=6`, required), `Verify code` button, `Use another contact` button.
  - Current bug/simulation: Hardcoded OTP `"123456"`, no expiry, no rate limit, no backend email delivery.
- **Create Password (`/create-password`)**:
  - Fields: `password` (required, `minLength=8`), `confirmation` (required, `minLength=8`), `Save new password` button.
  - Current bug/simulation: Accessible directly without any reset authorization token; does not update any backend user password.

### B. Public Discovery & Engagement (`src/components/site-pages.tsx`, `property-card.tsx`, `search-panel.tsx`)
- **Home (`/`) & Verified Listings (`/verified-listings`)**:
  - `SearchPanel`: `city` select, `type` select (`Any` | `Boys` | `Girls` | `Co-Living`), `Search stays` submit.
  - Listings sort select: `recommended` (Top rated) | `price` (Lowest monthly rent).
  - Quick accommodation filter buttons: `All types`, `Boys`, `Girls`, `Co-Living`.
  - `PropertyCard`: Heart toggle button (`favorites`), `View stay` link (`/hostels/$id`).
  - Current bug/simulation: Uses `PROPERTIES` array; favorites stored in LocalStorage even when logged out; no pagination.
- **Hostel Detail (`/hostels/$id`)**:
  - Tabs: `Overview`, `Facilities`, `Rooms & Sharing`, `Food Menu`, `Photos`, `Reviews`.
  - Buttons: `Book your slot` (header), `Ask about availability` (overview), `Book now` (on room card), Room sharing filter (`All`, `2`, `4`, `5`, `6`), Photo category filter (`All`, `Hostel Building`, `Rooms`, `Hall`, `Balcony`, `Dining Area`, `Others`), Photo lightbox open/close.
  - Current bug/simulation:
    - `createBooking` hardcodes `roomType: "4 sharing"` even when clicking `Twin sharing` or `5 sharing`!
    - Uses random 4-digit ID `BK-${1000..9999}`.
    - Allows unauthenticated bookings as `"New guest"`.
    - Facilities, Rooms, Food Menu, Photos, Reviews tabs render global static `FACILITY_ITEMS`, `ROOM_LISTINGS`, `WEEKLY_MENU`, `GALLERY_ITEMS`, `SAMPLE_REVIEWS` instead of hostel-specific records!
- **Standalone Public Pages (`/facilities`, `/rooms`, `/food-menu`, `/photos`)**:
  - Render static sample items. Rooms page `Book now` only triggers a fake toast. No property selector/context.
- **Contact (`/contact`)**:
  - Fields: `name` (required), `email` (email, required), `phone` (tel, required), `kind` (`General enquiry` | `Booking support` | `Property listing` | `Feedback`), `message` (required, `minLength=8`).
  - Current bug/simulation: Drops `phone` field when saving to `state.inquiries`!
- **List Your Hostel (`/list-your-hostel`)**:
  - Fields: `owner` (required), `phone` (tel, required, pattern `[+0-9 ()-]{8,18}`), `hostel` (required), `city` (required select), `area` (required), `type` (`Boys` | `Girls` | `Co-Living`), `rent` (number, `min="1"`, required), `address` (required, `minLength=10`).
  - Current bug/simulation: Drops `phone`, `area`, `type`, `rent`, `address` when saving to `state.listingRequests`! Does not require authenticated owner.

### C. Owner Workspace (`src/components/owner-shell.tsx`, `src/components/owner-pages.tsx`)
- **Shell & Route Protection**:
  - `OwnerShell`: No auth guard! Anyone can visit `/owner/*`.
  - Notifications bell reads `state.bookings` pending count (ignores `notificationsEnabled` toggle).
  - Profile menu shows `"Verified owner"` hardcoded even if unverified.
- **Dashboard (`/owner/dashboard`)**:
  - Displays 6 stats (Total rooms, Total floors, Total beds, Filled beds, Available beds, Occupancy %), Room & bed status bars (top 5), Today's food menu (hardcoded `WEEKLY_MENU[0]?.afternoon`), Recent updates (top 3), Bookings & enquiries (top 4).
- **Hostel Profile (`/owner/profile`)**:
  - Fields: `name`, `phone`, `email`, `address`, `description`, `state`, `district`, `pincode`, `coverImage` (file input).
  - Missing fields required by public listings: `city`, `locality`, `accommodation`, `lift`, `monthlyRent` (starting rent).
  - Current bug/simulation: `Save profile` shows fake toast; cover photo converts to Base64 data URL in LocalStorage; `Preview public page` shows toast instead of opening preview.
- **Rooms & Floors (`/owner/rooms`)**:
  - Floor filter select, `Add floor` button, `Add room` button, inline `Edit` + `Save` rent button.
  - Current bug/simulation: `Add room` silently creates 4-sharing, 4 beds, ₹11,200 rent without collecting room number, sharing, beds, or rent! No room editing for sharing/beds or room/floor deletion.
- **Beds & Occupancy (`/owner/beds`)**:
  - Floor filter select, `-` and `+` occupancy buttons per room.
  - Current bug/simulation: Local state only, no concurrency safety or backend persistence.
- **Facilities (`/owner/facilities`)**:
  - 9 checkboxes matching `FACILITY_ITEMS`, `Save facilities` button.
- **Food Menu (`/owner/food`)**:
  - `foodNote` textarea + `Save food details` button. Weekly menu is read-only hardcoded `WEEKLY_MENU` and serving times are static text.
- **Hostel Photos (`/owner/photos`)**:
  - `Add sample` button (must be removed in production), `Upload photo` file input, `Trash2` delete button per card.
  - Current bug/simulation: Stores Base64 strings without title or category.
- **Bookings (`/owner/bookings`)**:
  - Table with `Date`, `Customer`, `Room type`, `Status`, `Action` (`Confirm` / `Decline` for `Pending` bookings).
- **Reviews (`/owner/reviews`)**:
  - Displays static `SAMPLE_REVIEWS`, `Reply to review` button opens textarea, `Save reply` shows fake toast and discards reply.
- **Weekly Updates (`/owner/updates`)**:
  - `update` textarea (required, `minLength=5`, `maxLength=240`), `Post update` button.
- **Reports (`/owner/reports`)**:
  - Stats (Bed occupancy %, Open beds, Booking enquiries), Floor-by-floor occupancy bars, `Export CSV` button (client-side CSV without formula-injection protection).
- **Settings (`/owner/settings`)**:
  - `Booking notifications` checkbox, `Reset demo data` button (must be removed), `Preview public page` link (hardcoded to `PROPERTIES[0]?.id` i.e. `"palm-residency"`!).

---

## 6. Feature-to-Backend Mapping Matrix

| Feature / Route | Source Component | Required Models | Required API Endpoints | Auth & Roles | Acceptance Tests |
|---|---|---|---|---|---|
| Register `/register` | `AccountPage` | `User`, `OTPChallenge` | `POST /api/v1/auth/register/`, `POST /api/v1/auth/email-verification/send/`, `POST /api/v1/auth/email-verification/verify/` | Public (`AllowAny`); role `resident` or `owner` only | Reject duplicate email/phone, weak password, invalid role; create inactive/unverified email user & send verification |
| Login `/login` | `AccountPage` | `User` | `POST /api/v1/auth/login/`, `POST /api/v1/auth/refresh/`, `POST /api/v1/auth/logout/`, `GET /api/v1/auth/me/` | Public (`AllowAny`) for login; Auth for `me`/logout | Role mismatch rejected; HttpOnly refresh cookie + access token; rotation + blacklist on logout |
| Password Recovery `/forgot-password`, `/create-password` | `AccountPage` | `User`, `OTPChallenge`, `PasswordResetGrant` | `POST /api/v1/auth/forgot-password/`, `POST /api/v1/auth/verify-otp/`, `POST /api/v1/auth/reset-password/` | Public + Rate-limited; single-use grant | 6-digit CSPRNG OTP hashed, 5-min TTL, attempt limits, resend cooldown, generic response, reset invalidates refresh tokens |
| Public Discovery `/`, `/verified-listings` | `HomePage`, `ListingsPage`, `SearchPanel`, `PropertyCard` | `Hostel`, `Facility`, `Room` | `GET /api/v1/hostels/`, `GET /api/v1/hostels/featured/`, `GET /api/v1/hostels/cities/` | Public (`AllowAny`) | Only `approved` + `is_active` hostels returned; city filter, accommodation filter, price/rating sort, deterministic pagination |
| Hostel Detail `/hostels/$id` | `DetailPage` | `Hostel`, `Room`, `Facility`, `FoodMenu`, `HostelPhoto`, `Review` | `GET /api/v1/hostels/{id}/`, `.../rooms/`, `.../facilities/`, `.../food-menu/`, `.../photos/`, `.../reviews/` | Public (`AllowAny`) for approved hostels | Property-specific rooms/facilities/menu/photos/reviews; 404 for pending/rejected/suspended |
| Standalone Info Pages `/facilities`, `/rooms`, `/food-menu`, `/photos` | `FacilitiesPage`, `RoomsPage`, `FoodPage`, `PhotosPage` | `Facility`, `Hostel`, `Room`, `FoodMenu`, `HostelPhoto` | `GET /api/v1/hostels/facilities-catalog/`, `GET /api/v1/hostels/` (property selector) + property endpoints | Public (`AllowAny`) | Show platform info or allow selecting an approved hostel without fabricating property data |
| Favourites | `PropertyCard` | `Favorite` | `GET /api/v1/favorites/`, `POST /api/v1/favorites/`, `DELETE /api/v1/favorites/{hostel_id}/` | Authenticated (`resident` / `owner`) | Prevent duplicate favorites; guest prompted to login |
| Booking Enquiries | `DetailPage`, `RoomCard` | `Booking` | `POST /api/v1/bookings/`, `GET /api/v1/bookings/my/`, `GET /api/v1/bookings/my/{id}/` | Authenticated Resident | Preserve selected `room_type`; only approved hostels; duplicate protection; resident sees only own bookings |
| Reviews | `DetailPage` | `Review` | `GET /api/v1/hostels/{id}/reviews/`, `POST /api/v1/hostels/{id}/reviews/` | Auth Resident with confirmed booking + moderation | Rating 1..5; published reviews drive hostel rating/review count |
| Contact `/contact` | `ContactPage` | `ContactInquiry` | `POST /api/v1/contact/` | Public + Rate-limited | Persist `name`, `email`, `phone`, `kind`, `message`; admin manageable |
| Hostel Onboarding `/list-your-hostel` | `ListHostelPage` | `Hostel`, `Floor`, `FoodMenu` | `POST /api/v1/hostels/apply/` | Authenticated Owner | Persist all 8 fields; initial status `pending`; guide unauthenticated visitors to login/register |
| Owner Dashboard & Reports `/owner/dashboard`, `/owner/reports` | `Dashboard`, `Reports` | `Hostel`, `Floor`, `Room`, `Booking`, `FoodMenu`, `WeeklyUpdate` | `GET /api/v1/owner/dashboard/`, `GET /api/v1/owner/reports/`, `GET /api/v1/owner/reports/export/` | Owner Only (own hostel) | DB-aggregated metrics; Asia/Kolkata today's menu; formula-safe CSV export |
| Owner Profile & Preview `/owner/profile`, `/owner/settings` | `ProfileEditor`, `SettingsPage` | `Hostel`, `User` | `GET/PATCH /api/v1/owner/profile/`, `POST /api/v1/owner/profile/cover-image/`, `GET/PATCH /api/v1/owner/settings/`, `GET /api/v1/owner/preview/` | Owner Only (own hostel) | Sensitive identity/address/type changes on approved hostel trigger re-verification policy; cover upload validated |
| Owner Floors, Rooms & Beds `/owner/rooms`, `/owner/beds` | `RoomsManager`, `BedsManager` | `Floor`, `Room` | `GET/POST /api/v1/owner/floors/`, `GET/PATCH/DELETE /api/v1/owner/floors/{id}/`, `GET/POST /api/v1/owner/rooms/`, `GET/PATCH/DELETE /api/v1/owner/rooms/{id}/`, `PATCH /api/v1/owner/rooms/{id}/occupancy/` | Owner Only (own hostel) | Unique floor/room numbers; `0 <= filled_beds <= total_beds`; `select_for_update` atomic occupancy updates |
| Owner Facilities, Food, Photos, Bookings, Reviews, Updates | `OwnerPage` sections | `Facility`, `FoodMenu`, `HostelPhoto`, `Booking`, `Review`, `WeeklyUpdate` | `/api/v1/owner/facilities/`, `/food-menu/`, `/photos/`, `/bookings/`, `/reviews/`, `/updates/` | Owner Only (own hostel) | Strict owner isolation; multipart image validation; booking status transitions without altering occupancy |
