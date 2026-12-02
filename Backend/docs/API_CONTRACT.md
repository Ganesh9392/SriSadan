# SRI SADAN – Stays & Living: API Contract (`/api/v1/`)

**Base URL:** `/api/v1/`  
**Naming Convention:** Consistent `snake_case` across all JSON request and response fields; mapped on the frontend via typed adapters in `src/lib/api/`.  
**Timestamps:** ISO 8601 UTC strings (e.g. `2026-12-02T04:30:00Z`).  
**Monetary Values:** Decimal strings with 2 decimal places (e.g. `"11200.00"`).  
**OpenAPI Schema:** `GET /api/v1/schema/` and Swagger UI `GET /api/v1/docs/` (via `drf-spectacular`).

---

## 1. Standard Error Format & Status Codes

All error responses follow:

```json
{
  "code": "validation_error",
  "message": "Please correct the submitted information.",
  "errors": {
    "monthly_rent": ["Monthly rent must be greater than zero."]
  }
}
```

Status codes used: `200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `429`, `500`.

---

## 2. Health & System Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/health/` | AllowAny | Liveness check returning `{"status": "ok"}` (`200`) |
| `GET` | `/api/v1/ready/` | AllowAny | Readiness check verifying PostgreSQL `SELECT 1` (`200` or `503`) |

---

## 3. Authentication Endpoints (`/api/v1/auth/`)

- **Token Transport:** Access token (`15m`) returned in JSON (`access_token`) and kept in memory only. Refresh token stored in `HttpOnly`, `SameSite=Lax`, `Secure` (prod) cookie `srisadan_refresh`.
- **CSRF:** `GET /api/v1/auth/csrf/` sets CSRF cookie. `POST /api/v1/auth/refresh/` and `POST /api/v1/auth/logout/` require `X-CSRFToken`.

| Method | Path | Auth / Role | Request Body | Response (`200`/`201`) | Component |
|---|---|---|---|---|---|
| `GET` | `/api/v1/auth/csrf/` | AllowAny | — | `{"csrf_token": "..."}` | API client |
| `POST` | `/api/v1/auth/register/` | AllowAny | `{full_name, email, phone, role ("resident"\|"owner"), password, confirmation, terms_accepted}` | `201`: `{user, verification_required: true, message}` | `AccountPage(register)` |
| `POST` | `/api/v1/auth/login/` | AllowAny | `{identity, password, role ("resident"\|"owner"), remember}` | `200`: `{access_token, user}` + sets `srisadan_refresh` cookie | `AccountPage(login)` |
| `POST` | `/api/v1/auth/refresh/` | Refresh Cookie + CSRF | — | `200`: `{access_token, user}` + rotates cookie | API client |
| `POST` | `/api/v1/auth/logout/` | Auth / Refresh Cookie + CSRF | — | `204` + blacklists refresh token & clears cookie | `OwnerShell`, `PublicShell` |
| `GET` | `/api/v1/auth/me/` | Authenticated | — | `200`: `{id, full_name, email, phone, role, is_email_verified, notifications_enabled, has_hostel}` | `AuthContext` |
| `POST` | `/api/v1/auth/email-verification/send/` | AllowAny (rate-limited) | `{email}` | `200`: `{message}` (generic) | `AccountPage` |
| `POST` | `/api/v1/auth/email-verification/verify/` | AllowAny (rate-limited) | `{email, otp}` | `200`: `{message, is_email_verified: true}` | `AccountPage` |
| `POST` | `/api/v1/auth/forgot-password/` | AllowAny (rate-limited) | `{identity}` | `200`: `{message}` (generic anti-enumeration) | `AccountPage(forgot)` |
| `POST` | `/api/v1/auth/verify-otp/` | AllowAny (rate-limited) | `{identity, otp}` | `200`: `{reset_token, expires_at}` | `AccountPage(forgot)` |
| `POST` | `/api/v1/auth/reset-password/` | AllowAny | `{reset_token, password, confirmation}` | `200`: `{message}` (revokes all refresh tokens) | `AccountPage(create-password)` |

**Login Error Cases:**
- `401 authentication_failed` on invalid credentials or inactive user.
- `403 role_mismatch` if selected `role` does not match the user's account role.
- `403 email_not_verified` if `EMAIL_VERIFICATION_REQUIRED=True` and user has not verified email.
- `429 throttled` on brute-force attempts.

---

## 4. Public Discovery & Engagement Endpoints

| Method | Path | Auth / Role | Query / Body | Response | Component |
|---|---|---|---|---|---|
| `GET` | `/api/v1/hostels/` | AllowAny | `?city=&accommodation=&ordering=rating\|-rating\|monthly_rent\|-monthly_rent&page=1&page_size=9` | Paginated `{count, next, previous, results: HostelSummary[]}` | `ListingsPage`, selectors |
| `GET` | `/api/v1/hostels/featured/` | AllowAny | — | `{results: HostelSummary[]}` (top 3 approved) | `HomePage` |
| `GET` | `/api/v1/hostels/cities/` | AllowAny | — | `{cities: string[]}` (distinct approved cities) | `SearchPanel` |
| `GET` | `/api/v1/hostels/facilities-catalog/` | AllowAny | — | `{results: Facility[]}` | `FacilitiesPage` |
| `GET` | `/api/v1/hostels/{id}/` | AllowAny | — | `HostelDetail` (`404` if not approved+active) | `DetailPage` |
| `GET` | `/api/v1/hostels/{id}/rooms/` | AllowAny | `?sharing=` | `{results: RoomListingSummary[], rooms: Room[]}` | `DetailPage`, `RoomsPage` |
| `GET` | `/api/v1/hostels/{id}/facilities/` | AllowAny | — | `{results: Facility[]}` | `DetailPage`, `FacilitiesPage` |
| `GET` | `/api/v1/hostels/{id}/food-menu/` | AllowAny | — | `{food_note, meal_timings, menu: FoodMenuDay[]}` | `DetailPage`, `FoodPage` |
| `GET` | `/api/v1/hostels/{id}/photos/` | AllowAny | `?category=` | `{results: HostelPhoto[]}` | `DetailPage`, `PhotosPage` |
| `GET` | `/api/v1/hostels/{id}/reviews/` | AllowAny | `?page=` | Paginated `{count, results: PublicReview[], average_rating, review_count}` | `DetailPage` |
| `POST` | `/api/v1/hostels/{id}/reviews/` | Auth Resident | `{rating (1..5), comment}` | `201`: `PublicReview` (pending moderation) | `DetailPage` |
| `POST` | `/api/v1/hostels/apply/` | Auth Owner | `{owner_contact_name, contact_phone, name, city, locality, accommodation_type, starting_monthly_rent, address}` | `201`: `OwnerHostelProfile` (`verification_status="pending"`) | `ListHostelPage` |
| `GET` | `/api/v1/hostels/media/{path}` | Conditional | — | Image bytes (`200`), `403/404` if unapproved & requester is not owner/admin | `<img>` tags |

### Favourites & Bookings & Contact

| Method | Path | Auth / Role | Request Body | Response | Component |
|---|---|---|---|---|---|
| `GET` | `/api/v1/favorites/` | Authenticated | — | `{results: HostelSummary[], hostel_ids: string[]}` | `PropertyCard` |
| `POST` | `/api/v1/favorites/` | Authenticated | `{hostel_id}` | `201` (or `200` if already saved): `{hostel_id}` | `PropertyCard` |
| `DELETE` | `/api/v1/favorites/{hostel_id}/` | Authenticated | — | `204` | `PropertyCard` |
| `POST` | `/api/v1/bookings/` | Auth Resident | `{hostel_id, room_sharing?, room_type, notes?}` | `201`: `Booking`; `409` if duplicate pending enquiry | `DetailPage`, `RoomCard` |
| `GET` | `/api/v1/bookings/my/` | Auth Resident | `?page=` | Paginated `{count, results: Booking[]}` | Resident views |
| `GET` | `/api/v1/bookings/my/{id}/` | Auth Resident | — | `Booking` (`404` if not own) | Resident views |
| `POST` | `/api/v1/contact/` | AllowAny (rate-limited) | `{name, email, phone, kind, message}` | `201`: `{id, message}` | `ContactPage` |

---

## 5. Owner Workspace Endpoints (`/api/v1/owner/`)

All endpoints require `IsAuthenticated` + `IsOwnerRole` and strictly scope queries to `request.user`'s own hostel. Returns `404` with code `hostel_not_found` if the owner has not yet submitted a hostel via `/list-your-hostel`.

| Method | Path | Request Body | Response | Component |
|---|---|---|---|---|
| `GET` | `/api/v1/owner/dashboard/` | — | `{hostel, stats: {total_rooms, total_floors, total_beds, filled_beds, available_beds, occupancy_percentage}, room_summaries, todays_menu, recent_updates, recent_bookings}` | `Dashboard` |
| `GET, PATCH` | `/api/v1/owner/profile/` | Partial profile fields (`name`, `owner_contact_name`, `contact_phone`, `contact_email`, `address`, `description`, `state`, `district`, `pincode`, `city`, `locality`, `accommodation_type`, `has_lift`, `starting_monthly_rent`) | `OwnerHostelProfile` (includes `verification_status`, `rejection_reason`, `reverification_triggered`) | `ProfileEditor` |
| `POST` | `/api/v1/owner/profile/cover-image/` | `multipart/form-data`: `cover_image` | `OwnerHostelProfile` | `ProfileEditor` |
| `GET, POST` | `/api/v1/owner/floors/` | `POST`: `{number, label?}` | `{results: Floor[]}` / `201`: `Floor` | `RoomsManager` |
| `GET, PATCH, DELETE` | `/api/v1/owner/floors/{id}/` | `PATCH`: `{number?, label?}` | `Floor` / `204` (`409` if floor has rooms) | `RoomsManager` |
| `GET, POST` | `/api/v1/owner/rooms/` | `POST`: `{floor_id, room_number, sharing, total_beds, filled_beds?, monthly_rent, features?}` | `{results: Room[]}` / `201`: `Room` | `RoomsManager` |
| `GET, PATCH, DELETE` | `/api/v1/owner/rooms/{id}/` | `PATCH`: `{floor_id?, room_number?, sharing?, total_beds?, monthly_rent?, features?}` | `Room` / `204` (`409` if `filled_beds > 0`) | `RoomsManager` |
| `PATCH` | `/api/v1/owner/rooms/{id}/occupancy/` | `{delta: -1 \| 1}` or `{filled_beds: int}` | `Room` (atomic `select_for_update`) | `BedsManager` |
| `GET, PUT` | `/api/v1/owner/facilities/` | `PUT`: `{facility_ids: string[]}` | `{selected_ids: string[], facilities: Facility[]}` | `FacilitiesManager` |
| `GET, PUT` | `/api/v1/owner/food-menu/` | `PUT`: `{food_note, meal_timings: {morning, afternoon, night}, menu: FoodMenuDay[]}` | `{food_note, meal_timings, menu}` | `FoodManager` |
| `GET, POST` | `/api/v1/owner/photos/` | `POST multipart`: `{title, category, image}` | `{results: HostelPhoto[]}` / `201`: `HostelPhoto` | `PhotosManager` |
| `DELETE` | `/api/v1/owner/photos/{id}/` | — | `204` (deletes file & record) | `PhotosManager` |
| `GET` | `/api/v1/owner/bookings/` | `?status=&page=` | Paginated `{count, pending_count, results: Booking[]}` | `BookingsManager` |
| `PATCH` | `/api/v1/owner/bookings/{id}/status/` | `{status: "confirmed" \| "cancelled"}` | `Booking` (`409` on invalid transition) | `BookingsManager` |
| `GET` | `/api/v1/owner/reviews/` | `?page=` | Paginated `{count, results: OwnerReview[]}` | `ReviewsManager` |
| `PATCH` | `/api/v1/owner/reviews/{id}/reply/` | `{owner_reply}` | `OwnerReview` | `ReviewsManager` |
| `GET, POST` | `/api/v1/owner/updates/` | `POST`: `{message}` (5–240 chars) | `{results: WeeklyUpdate[]}` / `201`: `WeeklyUpdate` | `UpdatesManager` |
| `GET` | `/api/v1/owner/reports/` | — | `{total_rooms, total_floors, total_beds, filled_beds, available_beds, occupancy_percentage, total_bookings, floor_breakdown, room_breakdown}` | `Reports` |
| `GET` | `/api/v1/owner/reports/export/` | — | `text/csv` attachment with formula-injection neutralization | `Reports` |
| `GET, PATCH` | `/api/v1/owner/settings/` | `PATCH`: `{notifications_enabled}` | `{notifications_enabled, hostel_id, hostel_name, hostel_address, verification_status}` | `SettingsPage` |
| `GET` | `/api/v1/owner/preview/` | — | Full `HostelDetail` + `is_owner_preview: true` + `verification_status` | `ProfileEditor`, `SettingsPage` |
