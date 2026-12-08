# SRI SADAN – Stays & Living: Database Design

## 1. Overview

The backend uses **SQLite** (`Backend/db.sqlite3`) via Django ORM with a modular monolithic architecture split across four Django applications:

- `users`: Custom user accounts, email verification / password-reset OTP challenges, and single-use password reset grants.
- `hostels`: Hostel properties, verification lifecycle, floors, rooms, occupancy, facility catalog, weekly food menus, photos, and resident favourites.
- `bookings`: Resident booking enquiries and status transitions.
- `interactions`: Moderated resident reviews + owner replies, owner weekly updates, and public contact enquiries.

All primary keys use database-independent `UUIDv4` (`UUIDField(primary_key=True, default=uuid.uuid4, editable=False)`). Monetary values use `NUMERIC(10, 2)` (`DecimalField`). All timestamps are timezone-aware (`UTC` in SQLite, formatted in `Asia/Kolkata` where business-day logic applies).

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    User ||--o{ OTPChallenge : "receives"
    User ||--o{ PasswordResetGrant : "authorized_by"
    User ||--o{ Hostel : "owns"
    User ||--o{ Favorite : "saves"
    User ||--o{ Booking : "submits"
    User ||--o{ Review : "writes"
    User ||--o{ WeeklyUpdate : "posts"

    Hostel ||--o{ Floor : "contains"
    Hostel ||--o{ Room : "offers"
    Floor ||--o{ Room : "houses"
    Hostel }o--o{ Facility : "provides"
    Hostel ||--o{ FoodMenu : "serves"
    Hostel ||--o{ HostelPhoto : "displays"
    Hostel ||--o{ Favorite : "saved_in"
    Hostel ||--o{ Booking : "receives"
    Hostel ||--o{ Review : "receives"
    Hostel ||--o{ WeeklyUpdate : "publishes"

    User {
        uuid id PK
        string full_name
        string email UK
        string phone UK
        string role
        boolean is_active
        boolean is_email_verified
        boolean notifications_enabled
        datetime created_at
    }

    OTPChallenge {
        uuid id PK
        uuid user_id FK
        string purpose
        string code_hash
        datetime expires_at
        int attempts
        boolean is_used
    }

    PasswordResetGrant {
        uuid id PK
        uuid user_id FK
        string token_hash UK
        datetime expires_at
        boolean is_used
    }

    Hostel {
        uuid id PK
        uuid owner_id FK
        string name
        string slug UK
        string city
        string locality
        string accommodation_type
        decimal starting_monthly_rent
        string verification_status
        boolean is_active
        datetime verified_at
        uuid verified_by_id FK
    }

    Floor {
        uuid id PK
        uuid hostel_id FK
        int number
        string label
    }

    Room {
        uuid id PK
        uuid hostel_id FK
        uuid floor_id FK
        string room_number
        int sharing
        int total_beds
        int filled_beds
        decimal monthly_rent
    }

    Facility {
        uuid id PK
        string slug UK
        string title UK
        string icon
    }

    FoodMenu {
        uuid id PK
        uuid hostel_id FK
        int day_of_week
        string morning
        string afternoon
        string night
    }

    HostelPhoto {
        uuid id PK
        uuid hostel_id FK
        string category
        string title
        string image
    }

    Favorite {
        uuid id PK
        uuid user_id FK
        uuid hostel_id FK
    }

    Booking {
        uuid id PK
        string reference UK
        uuid resident_id FK
        uuid hostel_id FK
        int room_sharing
        string room_type
        string status
        datetime created_at
    }

    Review {
        uuid id PK
        uuid hostel_id FK
        uuid resident_id FK
        int rating
        text comment
        text owner_reply
        string status
    }

    WeeklyUpdate {
        uuid id PK
        uuid hostel_id FK
        uuid author_id FK
        string message
        datetime created_at
    }

    ContactInquiry {
        uuid id PK
        string name
        string email
        string phone
        string kind
        text message
        string status
    }
```

---

## 3. Detailed Models, Fields & Constraints

### 3.1 `users` App

#### `User` (`users_user`)
- `id`: `UUIDField` (PK)
- `full_name`: `CharField(max_length=150)`
- `email`: `EmailField(unique=True, db_index=True)` — normalized lowercase
- `phone`: `CharField(max_length=20, unique=True, db_index=True)` — normalized (`+91...` or E.164)
- `role`: `CharField(max_length=20, choices=['resident', 'owner', 'admin'])` — public registration restricts to `resident` or `owner`
- `is_active`: `BooleanField(default=True)`
- `is_staff`: `BooleanField(default=False)`
- `is_email_verified`: `BooleanField(default=False)`
- `notifications_enabled`: `BooleanField(default=True)`
- `terms_accepted_at`: `DateTimeField(null=True, blank=True)`
- `created_at`, `updated_at`: `DateTimeField`

#### `OTPChallenge` (`users_otpchallenge`)
- `id`: `UUIDField` (PK)
- `user`: `ForeignKey(User, on_delete=CASCADE, related_name='otp_challenges')`
- `purpose`: `CharField(max_length=32, choices=['email_verification', 'password_reset'])`
- `code_hash`: `CharField(max_length=128)` — HMAC-SHA256 using `SECRET_KEY`
- `expires_at`: `DateTimeField` (5-minute TTL)
- `attempts`: `PositiveSmallIntegerField(default=0)`
- `max_attempts`: `PositiveSmallIntegerField(default=5)`
- `is_used`: `BooleanField(default=False)`
- `invalidated_at`: `DateTimeField(null=True, blank=True)`
- `created_at`: `DateTimeField`
- **Index**: `(user, purpose, is_used, created_at)`

#### `PasswordResetGrant` (`users_passwordresetgrant`)
- `id`: `UUIDField` (PK)
- `user`: `ForeignKey(User, on_delete=CASCADE, related_name='password_reset_grants')`
- `token_hash`: `CharField(max_length=128, unique=True)`
- `expires_at`: `DateTimeField` (10-minute TTL)
- `is_used`: `BooleanField(default=False)`
- `created_at`: `DateTimeField`

---

### 3.2 `hostels` App

#### `Facility` (`hostels_facility`)
- `id`: `UUIDField` (PK)
- `slug`: `SlugField(max_length=80, unique=True)`
- `title`: `CharField(max_length=100, unique=True)`
- `description`: `TextField()`
- `icon`: `CharField(max_length=40)`
- `display_order`: `PositiveSmallIntegerField(default=0)`

Seeded via initial data migration with the 9 canonical facilities: Free Wi-Fi, Comfortable Rooms, Attached Bathroom, Delicious Food, Washing Machines, CCTV Security, Power Backup, RO Water, Common TV Hall.

#### `Hostel` (`hostels_hostel`)
- `id`: `UUIDField` (PK)
- `owner`: `ForeignKey(User, on_delete=PROTECT, related_name='hostels')`
- `owner_contact_name`: `CharField(max_length=150)`
- `contact_phone`: `CharField(max_length=20)`
- `contact_email`: `EmailField(blank=True)`
- `name`: `CharField(max_length=200)`
- `slug`: `SlugField(max_length=220, unique=True)`
- `city`: `CharField(max_length=100, db_index=True)`
- `locality`: `CharField(max_length=150)`
- `address`: `TextField()`
- `state`: `CharField(max_length=100, blank=True)`
- `district`: `CharField(max_length=100, blank=True)`
- `pincode`: `CharField(max_length=12, blank=True)`
- `accommodation_type`: `CharField(max_length=20, choices=['Boys', 'Girls', 'Co-Living'], db_index=True)`
- `starting_monthly_rent`: `DecimalField(max_digits=10, decimal_places=2)`
- `description`: `TextField(blank=True)`
- `has_lift`: `BooleanField(default=False)`
- `cover_image`: `ImageField(upload_to=..., null=True, blank=True)`
- `verification_status`: `CharField(max_length=20, choices=['pending', 'approved', 'rejected', 'suspended'], default='pending', db_index=True)`
- `is_active`: `BooleanField(default=True, db_index=True)`
- `verified_at`: `DateTimeField(null=True, blank=True)`
- `verified_by`: `ForeignKey(User, null=True, blank=True, on_delete=SET_NULL, related_name='verified_hostels')`
- `rejection_reason`: `TextField(blank=True)`
- `food_note`: `TextField(blank=True)`
- `meal_timings`: `JSONField(default=dict)`
- `facilities`: `ManyToManyField(Facility, blank=True, related_name='hostels')`
- `created_at`, `updated_at`: `DateTimeField`
- **Check Constraints**: `starting_monthly_rent > 0`
- **Indexes**: `(verification_status, is_active, city, accommodation_type)`

#### `Floor` (`hostels_floor`)
- `id`: `UUIDField` (PK)
- `hostel`: `ForeignKey(Hostel, on_delete=CASCADE, related_name='floors')`
- `number`: `PositiveSmallIntegerField()`
- `label`: `CharField(max_length=50, blank=True)`
- **Unique Constraint**: `(hostel, number)`
- **Check Constraint**: `number >= 1`

#### `Room` (`hostels_room`)
- `id`: `UUIDField` (PK)
- `hostel`: `ForeignKey(Hostel, on_delete=CASCADE, related_name='rooms')`
- `floor`: `ForeignKey(Floor, on_delete=PROTECT, related_name='rooms')`
- `room_number`: `CharField(max_length=20)`
- `sharing`: `PositiveSmallIntegerField()`
- `total_beds`: `PositiveSmallIntegerField()`
- `filled_beds`: `PositiveSmallIntegerField(default=0)`
- `monthly_rent`: `DecimalField(max_digits=10, decimal_places=2)`
- `features`: `JSONField(default=list, blank=True)`
- `image`: `ImageField(upload_to=..., null=True, blank=True)`
- `created_at`, `updated_at`: `DateTimeField`
- **Unique Constraint**: `(hostel, room_number)`
- **Check Constraints**: `sharing >= 1`, `total_beds >= 1`, `filled_beds >= 0`, `filled_beds <= total_beds`, `monthly_rent > 0`

#### `FoodMenu` (`hostels_foodmenu`)
- `id`: `UUIDField` (PK)
- `hostel`: `ForeignKey(Hostel, on_delete=CASCADE, related_name='food_menus')`
- `day_of_week`: `PositiveSmallIntegerField()` (`0=Monday` through `6=Sunday`)
- `morning`: `CharField(max_length=255, blank=True)`
- `afternoon`: `CharField(max_length=255, blank=True)`
- `night`: `CharField(max_length=255, blank=True)`
- `updated_at`: `DateTimeField`
- **Unique Constraint**: `(hostel, day_of_week)`
- **Check Constraint**: `0 <= day_of_week <= 6`

#### `HostelPhoto` (`hostels_hostelphoto`)
- `id`: `UUIDField` (PK)
- `hostel`: `ForeignKey(Hostel, on_delete=CASCADE, related_name='photos')`
- `category`: `CharField(max_length=30, choices=['Hostel Building', 'Rooms', 'Hall', 'Balcony', 'Dining Area', 'Others'])`
- `title`: `CharField(max_length=150)`
- `image`: `ImageField(upload_to=...)`
- `created_at`: `DateTimeField`

#### `Favorite` (`hostels_favorite`)
- `id`: `UUIDField` (PK)
- `user`: `ForeignKey(User, on_delete=CASCADE, related_name='favorites')`
- `hostel`: `ForeignKey(Hostel, on_delete=CASCADE, related_name='favorited_by')`
- `created_at`: `DateTimeField`
- **Unique Constraint**: `(user, hostel)`

---

### 3.3 `bookings` App

#### `Booking` (`bookings_booking`)
- `id`: `UUIDField` (PK)
- `reference`: `CharField(max_length=16, unique=True, editable=False)` (cryptographically generated, e.g. `BK-A94F12C8`)
- `resident`: `ForeignKey(User, on_delete=CASCADE, related_name='bookings')`
- `hostel`: `ForeignKey(Hostel, on_delete=CASCADE, related_name='bookings')`
- `room_sharing`: `PositiveSmallIntegerField(null=True, blank=True)`
- `room_type`: `CharField(max_length=80)`
- `notes`: `TextField(blank=True)`
- `status`: `CharField(max_length=20, choices=['pending', 'confirmed', 'cancelled'], default='pending', db_index=True)`
- `status_updated_at`: `DateTimeField(null=True, blank=True)`
- `created_at`, `updated_at`: `DateTimeField`
- **Partial Unique Constraint**: Unique `(resident, hostel, room_type)` where `status = 'pending'` to enforce atomic duplicate-enquiry protection.

---

### 3.4 `interactions` App

#### `Review` (`interactions_review`)
- `id`: `UUIDField` (PK)
- `hostel`: `ForeignKey(Hostel, on_delete=CASCADE, related_name='reviews')`
- `resident`: `ForeignKey(User, on_delete=CASCADE, related_name='reviews')`
- `rating`: `PositiveSmallIntegerField()`
- `comment`: `TextField()`
- `owner_reply`: `TextField(blank=True)`
- `owner_replied_at`: `DateTimeField(null=True, blank=True)`
- `status`: `CharField(max_length=20, choices=['pending', 'published', 'hidden'], default='pending', db_index=True)`
- `created_at`, `updated_at`: `DateTimeField`
- **Unique Constraint**: `(hostel, resident)`
- **Check Constraint**: `1 <= rating <= 5`

#### `WeeklyUpdate` (`interactions_weeklyupdate`)
- `id`: `UUIDField` (PK)
- `hostel`: `ForeignKey(Hostel, on_delete=CASCADE, related_name='weekly_updates')`
- `author`: `ForeignKey(User, on_delete=CASCADE, related_name='weekly_updates')`
- `message`: `CharField(max_length=240)`
- `created_at`: `DateTimeField`

#### `ContactInquiry` (`interactions_contactinquiry`)
- `id`: `UUIDField` (PK)
- `name`: `CharField(max_length=150)`
- `email`: `EmailField()`
- `phone`: `CharField(max_length=20)`
- `kind`: `CharField(max_length=40, choices=['General enquiry', 'Booking support', 'Property listing', 'Feedback'])`
- `message`: `TextField()`
- `status`: `CharField(max_length=20, choices=['new', 'in_progress', 'resolved'], default='new')`
- `admin_notes`: `TextField(blank=True)`
- `created_at`, `updated_at`: `DateTimeField`

---

## 4. Business Policies Enforced at Data & Service Layers

1. **Starting Rent Policy**: `Hostel.effective_monthly_rent` equals `MIN(Room.monthly_rent)` across the hostel's rooms when rooms exist; otherwise it falls back to `Hostel.starting_monthly_rent`.
2. **Occupancy Concurrency**: `Room.filled_beds` modifications execute inside `@transaction.atomic` with `Room.objects.select_for_update()`.
3. **Booking vs. Occupancy Separation**: Confirming a booking updates `Booking.status = 'confirmed'` and never mutates `Room.filled_beds`.
4. **Re-verification Policy**: Updating an `approved` hostel's `name`, `city`, `locality`, `address`, or `accommodation_type` automatically resets `verification_status = 'pending'` and clears `verified_at` and `verified_by`.
5. **Review Eligibility Policy**: Only residents with at least one `confirmed` booking at the hostel may submit a review; reviews enter `pending` status for Django Admin moderation (`published` reviews compute public ratings).
