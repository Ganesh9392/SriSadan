# SRI SADAN – Stays & Living Backend

Production-oriented Django + Django REST Framework + PostgreSQL backend for the SRI SADAN hostel & PG discovery and owner-management platform.

---

## Architecture

Modular monolith in `Backend/`:

- `config/`: Settings, URLs, exception formatting, pagination, health/readiness probes.
- `users/`: Custom `User` model (`resident`, `owner`, `admin`), JWT + HttpOnly refresh cookie + token rotation/blacklisting, CSRF protection, email verification & password recovery OTPs, single-use `PasswordResetGrant`.
- `hostels/`: `Hostel`, physical verification lifecycle (`pending`, `approved`, `rejected`, `suspended`), `Floor`, `Room`, concurrency-safe occupancy, `Facility` catalog, `FoodMenu`, `HostelPhoto` (Pillow sanitization & protected media delivery), `Favorite`.
- `bookings/`: `Booking` enquiries with secure reference codes, duplicate protection, and strict enquiry-vs-occupancy separation.
- `interactions/`: Moderated `Review` + owner replies, `WeeklyUpdate`, `ContactInquiry`.

---

## Local Development Setup

### 1. Prerequisites
- Python 3.12+
- PostgreSQL 17+ (or Docker Compose)
- Bun / Node.js 22+ for the frontend (`../screenshot-to-scene-0148-main`)

### 2. Backend Setup

```bash
cd Backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env with your PostgreSQL DATABASE_URL and DJANGO_DEBUG=True
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 8000
```

> **Note:** Never create default administrator credentials. Always create administrators interactively via `python manage.py createsuperuser`.

### 3. Optional Development Sample Data
To populate deterministic sample verified hostels in **development only** (`DJANGO_DEBUG=True` required; demo owner accounts have unusable passwords):

```bash
python manage.py seed_dev_data
```

### 4. Docker Compose (PostgreSQL + Backend)

```bash
cd Backend
cp .env.example .env
# Update DJANGO_SECRET_KEY and POSTGRES_PASSWORD
docker compose up --build -d
docker compose exec backend python manage.py createsuperuser
```

---

## Frontend Integration & Deployment

Frontend lives independently in `../screenshot-to-scene-0148-main` (TanStack Start + Nitro SSR):

```bash
cd screenshot-to-scene-0148-main
cp .env.example .env
# Set VITE_API_BASE_URL=http://127.0.0.1:8000
bun install
bun run dev
```

For production builds, `bun run build` outputs an SSR server bundle via Nitro (`.output/server/index.mjs` and `.output/public/`). It is **not** a static SPA-only build and must be deployed to a compatible SSR/worker runtime (or configured Nitro Node/Cloudflare target) with `VITE_API_BASE_URL` pointing to the HTTPS backend origin.

---

## Production Configuration Checklist

1. **Secrets & Core**: Set `DJANGO_DEBUG=False`, a 50+ char random `DJANGO_SECRET_KEY`, and exact `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `FRONTEND_URL`.
2. **HTTPS & Reverse Proxy**: Terminate TLS at Nginx/Caddy/Cloudflare, set `SECURE_SSL_REDIRECT=True`, `AUTH_COOKIE_SECURE=True`, `CSRF_COOKIE_SECURE=True`, and `TRUSTED_PROXY=True` (only behind a trusted proxy).
3. **SMTP Email Delivery**: Configure `EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS=True`, `DEFAULT_FROM_EMAIL`, `SUPPORT_NOTIFICATION_EMAIL`.
4. **Object Storage (S3-Compatible)**: Set `MEDIA_STORAGE_BACKEND=s3` and configure `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_STORAGE_BUCKET_NAME`, `AWS_S3_REGION_NAME` (keep `default_acl=private` and signed URLs enabled for unpublished hostel privacy).
5. **Multi-Worker Rate Limiting**: Set `RATE_LIMIT_CACHE_URL` to a shared Redis/Memcached cache (`redis://...`) or enforce rate limits at your reverse proxy/WAF; `locmemcache://` is per-process only.
6. **Legal & Policy Content**: Supply finalized Terms of Service and Privacy Policy pages/copy before public launch (including retention, deletion, and grievance contact details).
7. **OAuth Social Sign-In**: Google/Facebook controls are hidden because OAuth client secrets are not configured.

---

## Database Operations, Backups & Rollback

### Backup & Restore
```bash
# Backup (custom compressed format)
pg_dump -Fc -h <host> -U <user> -d srisadan -f srisadan_$(date +%F).dump

# Restore
pg_restore -h <host> -U <user> -d srisadan --clean --if-exists srisadan_YYYY-MM-DD.dump
```

### Migrations & Rollback
- Apply migrations before rolling out new Gunicorn workers: `python manage.py migrate --noinput`.
- Collect static files: `python manage.py collectstatic --noinput`.
- Verify deployment readiness: `python manage.py check --deploy`.
- Health endpoints: `GET /api/v1/health/` (liveness) and `GET /api/v1/ready/` (PostgreSQL connectivity).
- To roll back an app migration prior to code downgrade: `python manage.py migrate <app_label> <previous_migration_name>`. Always take a `pg_dump` snapshot before destructive schema rollbacks.

---

## End-to-End (Playwright) Verification

An automated full-stack E2E suite lives in [`e2e/run_e2e.py`](e2e/run_e2e.py). It uses a dedicated isolated PostgreSQL database (`srisadan_e2e`) and temporary directories for uploaded files and OTP email output, leaving the `srisadan` development database untouched.

```bash
# Install Playwright into the backend venv (or a separate tooling venv)
pip install -r Backend/e2e/requirements.txt
# Install browser binary if not using system MS Edge (or set E2E_PLAYWRIGHT_CHANNEL="")
playwright install chromium

# Run the complete A–G workflow suite (desktop & mobile viewports)
python Backend/e2e/run_e2e.py

# Run individual late workflows against an isolated seeded state
python Backend/e2e/run_e2e.py --workflow E
python Backend/e2e/run_e2e.py --workflow F
python Backend/e2e/run_e2e.py --workflow G
```

Environment overrides (all optional): `E2E_DB_URL`, `E2E_DB_NAME`, `E2E_DB_HOST`, `E2E_DB_PORT`, `E2E_DB_USER`, `PG_BIN`, `E2E_BACKEND_PYTHON`, `E2E_FRONTEND_DIR`, `E2E_BACKEND_URL`, `E2E_FRONTEND_URL`, and `E2E_PLAYWRIGHT_CHANNEL`.
