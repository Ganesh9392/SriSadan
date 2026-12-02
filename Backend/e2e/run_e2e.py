"""Full-stack browser E2E verification for SRI SADAN (Workflows A-G + Responsive + Security)."""

import argparse
import json
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zlib
from playwright.sync_api import sync_playwright

BACKEND_DIR = Path(__file__).resolve().parents[1]
FRONTEND_DIR = Path(os.environ.get("E2E_FRONTEND_DIR", str(BACKEND_DIR.parent / "screenshot-to-scene-0148-main")))
PG_BIN = Path(os.environ.get("PG_BIN", r"C:\Program Files\PostgreSQL\17\bin"))
DROPDB_EXE = str(PG_BIN / ("dropdb.exe" if os.name == "nt" else "dropdb")) if PG_BIN.exists() else "dropdb"
CREATEDB_EXE = str(PG_BIN / ("createdb.exe" if os.name == "nt" else "createdb")) if PG_BIN.exists() else "createdb"

DEFAULT_VENV_PYTHON = BACKEND_DIR / ".venv" / ("Scripts" if os.name == "nt" else "bin") / ("python.exe" if os.name == "nt" else "python")
BACKEND_PYTHON = os.environ.get("E2E_BACKEND_PYTHON", str(DEFAULT_VENV_PYTHON if DEFAULT_VENV_PYTHON.exists() else Path(sys.executable)))
BACKEND_URL = os.environ.get("E2E_BACKEND_URL", "http://127.0.0.1:8000")
FRONTEND_URL = os.environ.get("E2E_FRONTEND_URL", "http://127.0.0.1:3000")
E2E_DB_URL = os.environ.get("E2E_DB_URL", "postgresql://srisadan@127.0.0.1:5433/srisadan_e2e")
E2E_DB_NAME = os.environ.get("E2E_DB_NAME", "srisadan_e2e")
E2E_DB_HOST = os.environ.get("E2E_DB_HOST", "127.0.0.1")
E2E_DB_PORT = os.environ.get("E2E_DB_PORT", "5433")
E2E_DB_USER = os.environ.get("E2E_DB_USER", "srisadan")
BROWSER_CHANNEL = os.environ.get("E2E_PLAYWRIGHT_CHANNEL", "msedge" if os.name == "nt" else "")


def make_env(tmp_dir: Path):
    email_dir = tmp_dir / "emails"
    private_media_dir = tmp_dir / "private_media"
    media_dir = tmp_dir / "media"
    email_dir.mkdir(parents=True, exist_ok=True)
    private_media_dir.mkdir(parents=True, exist_ok=True)
    media_dir.mkdir(parents=True, exist_ok=True)

    env = os.environ.copy()
    env.update(
        {
            "DJANGO_DEBUG": "True",
            "DJANGO_SECRET_KEY": "e2e-test-secret-key-at-least-fifty-characters-long-123456",
            "DJANGO_ALLOWED_HOSTS": "localhost,127.0.0.1",
            "DATABASE_URL": E2E_DB_URL,
            "FRONTEND_URL": FRONTEND_URL,
            "CORS_ALLOWED_ORIGINS": f"{FRONTEND_URL},http://localhost:3000",
            "CSRF_TRUSTED_ORIGINS": f"{FRONTEND_URL},http://localhost:3000",
            "EMAIL_BACKEND": "django.core.mail.backends.filebased.EmailBackend",
            "EMAIL_FILE_PATH": str(email_dir),
            "PRIVATE_MEDIA_ROOT": str(private_media_dir),
            "MEDIA_ROOT": str(media_dir),
            "EMAIL_VERIFICATION_REQUIRED": "True",
            "AUTH_COOKIE_SECURE": "False",
            "CSRF_COOKIE_SECURE": "False",
            "SECURE_SSL_REDIRECT": "False",
            "THROTTLE_OTP_SEND_RATE": "100/minute",
            "THROTTLE_OTP_VERIFY_RATE": "100/minute",
            "THROTTLE_LOGIN_RATE": "100/minute",
            "VITE_API_BASE_URL": BACKEND_URL,
        }
    )
    return env, email_dir


def api_request(method: str, path: str, body: dict | None = None, token: str | None = None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(f"{BACKEND_URL}{path}", data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="ignore")
        return exc.code, (json.loads(raw) if raw else None)


def wait_for_http(url: str, timeout: float = 30.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                if resp.status < 500:
                    return
        except Exception:
            time.sleep(0.4)
    raise RuntimeError(f"Timed out waiting for {url}")


def read_latest_otp(email_dir: Path, recipient_email: str, after_time: float) -> str:
    deadline = time.time() + 15.0
    while time.time() < deadline:
        files = sorted(email_dir.glob("*"), key=lambda p: p.stat().st_mtime, reverse=True)
        for f in files:
            if f.stat().st_mtime < after_time - 1.0:
                continue
            text = f.read_text(encoding="utf-8", errors="ignore")
            if recipient_email.lower() in text.lower():
                match = re.search(r"verification code is:\s*(\d{6})", text)
                if match:
                    return match.group(1)
        time.sleep(0.25)
    raise RuntimeError(f"No OTP email found for {recipient_email}")


def _make_valid_png(path: Path, width: int = 64, height: int = 64):
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack("!IIBBBBB", width, height, 8, 2, 0, 0, 0)
    raw = b"".join(b"\x00" + b"\x2d\x5f\xa5" * width for _ in range(height))
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def prepare_e2e_resources(env, upload_img_path: Path):
    _make_valid_png(upload_img_path)

    subprocess.run(
        [DROPDB_EXE, "-h", E2E_DB_HOST, "-p", E2E_DB_PORT, "-U", E2E_DB_USER, "--if-exists", E2E_DB_NAME],
        check=True,
    )
    subprocess.run(
        [CREATEDB_EXE, "-h", E2E_DB_HOST, "-p", E2E_DB_PORT, "-U", E2E_DB_USER, E2E_DB_NAME],
        check=True,
    )
    subprocess.run([BACKEND_PYTHON, "manage.py", "migrate", "--noinput"], cwd=BACKEND_DIR, env=env, check=True)
    subprocess.run(
        [
            BACKEND_PYTHON,
            "manage.py",
            "shell",
            "-c",
            (
                "from users.models import User; "
                "User.objects.create_superuser("
                "email='e2e_admin@srisadan.local', "
                "phone='+919800009999', "
                "full_name='Platform Admin', "
                "password='AdminPassword!123')"
            ),
        ],
        cwd=BACKEND_DIR,
        env=env,
        check=True,
    )


def seed_post_d_state(env):
    code = (
        "from django.utils import timezone; "
        "from users.models import User; "
        "from hostels.models import Hostel, Floor, Room; "
        "from interactions.models import WeeklyUpdate; "
        "from bookings.models import Booking; "
        "admin = User.objects.get(email='e2e_admin@srisadan.local'); "
        "owner1 = User.objects.create_user(email='e2e_owner1@srisadan.local', phone='+919800001001', full_name='Suresh Reddy', role='owner', is_email_verified=True, password='OwnerPass!123'); "
        "resident = User.objects.create_user(email='e2e_resident@srisadan.local', phone='+919800001002', full_name='Ananya Rao', role='resident', is_email_verified=True, password='ResidentPass!123'); "
        "hostel = Hostel.objects.create(owner=owner1, owner_contact_name='Suresh Reddy', contact_phone='+919800001001', contact_email='e2e_owner1@srisadan.local', name='Sri Sadan E2E Residency', slug='sri-sadan-e2e-residency', city='Hyderabad', locality='Madhapur', accommodation_type='Girls', address='Plot 21, Cyber Hills, Madhapur, Hyderabad 500081', starting_monthly_rent=10500, verification_status='approved', verified_at=timezone.now(), verified_by=admin, is_active=True); "
        "floor1 = Floor.objects.create(hostel=hostel, number=1, label='Floor 1'); "
        "Room.objects.create(hostel=hostel, floor=floor1, room_number='101', sharing=2, total_beds=2, filled_beds=1, monthly_rent=15000); "
        "WeeklyUpdate.objects.create(hostel=hostel, author=owner1, message='E2E Solar water heater maintenance completed.'); "
        "Booking.objects.create(hostel=hostel, resident=resident, room_sharing=2, room_type='Twin sharing', status='confirmed')"
    )
    subprocess.run([BACKEND_PYTHON, "manage.py", "shell", "-c", code], cwd=BACKEND_DIR, env=env, check=True)


def start_backend(env):
    proc = subprocess.Popen(
        [BACKEND_PYTHON, "manage.py", "runserver", "127.0.0.1:8000", "--noreload"],
        cwd=BACKEND_DIR,
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.STDOUT,
    )
    wait_for_http(f"{BACKEND_URL}/api/v1/ready/", timeout=30)
    return proc


def start_frontend(env):
    proc = subprocess.Popen(
        ["bun", "run", "dev", "--port", "3000", "--host", "127.0.0.1"],
        cwd=FRONTEND_DIR,
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.STDOUT,
    )
    wait_for_http(f"{FRONTEND_URL}/", timeout=45)
    return proc


def run_e2e(workflow: str = "all"):
    with tempfile.TemporaryDirectory(prefix="srisadan_e2e_") as tmp_name:
        tmp_dir = Path(tmp_name)
        upload_img_path = tmp_dir / "e2e_room.png"
        env, email_dir = make_env(tmp_dir)
        prepare_e2e_resources(env, upload_img_path)
        if workflow in {"E", "F", "G"}:
            seed_post_d_state(env)

        backend_proc = start_backend(env)
        frontend_proc = start_frontend(env)

        console_errors = []
        page_errors = []
        server_500s = []
        http_failures = []
        api_log = []
        nav_log = []
        tracked_pages = []

        def attach_listeners(page, label):
            tracked_pages.append((label, page))
            page.on("pageerror", lambda err: page_errors.append(f"[{label}] {err}"))
            page.on("framenavigated", lambda frame: nav_log.append(f"[{label}] {frame.url}") if frame == page.main_frame else None)
            def on_console(msg):
                if msg.type != "error":
                    return
                if "401" in msg.text or "403" in msg.text or "status of 40" in msg.text:
                    return
                # Chromium emits a Permissions-Policy notice for Django built-in admin's legacy unload listener.
                if label == "admin" and "Permissions policy violation: unload" in msg.text:
                    return
                console_errors.append(f"[{label}] {msg.text}")

            page.on("console", on_console)

            def on_response(res):
                if BACKEND_URL in res.url:
                    api_log.append(f"[{label}] {res.status} {res.request.method} {res.url}")
                if res.status >= 500:
                    server_500s.append(f"[{label}] {res.status} {res.url}")
                if res.status >= 400 and BACKEND_URL in res.url:
                    http_failures.append(f"[{label}] {res.status} {res.request.method} {res.url}")

            page.on("response", on_response)

        try:
            with sync_playwright() as p:
                launch_kwargs = {"headless": True}
                if BROWSER_CHANNEL:
                    launch_kwargs["channel"] = BROWSER_CHANNEL
                browser = p.chromium.launch(**launch_kwargs)
                try:
                    owner_ctx = browser.new_context(viewport={"width": 1280, "height": 800}, accept_downloads=True)
                    owner_page = owner_ctx.new_page()
                    attach_listeners(owner_page, "owner")

                    res_ctx = browser.new_context(viewport={"width": 1280, "height": 800})
                    res_page = res_ctx.new_page()
                    attach_listeners(res_page, "resident")

                    if workflow == "all":
                        # WORKFLOW B: Owner Onboarding
                        t0 = time.time()
                        with owner_page.expect_response(lambda r: "/api/v1/auth/refresh/" in r.url, timeout=30000):
                            owner_page.goto(f"{FRONTEND_URL}/register", wait_until="load")
                        owner_page.fill('input[name="name"]', "Suresh Reddy")
                        owner_page.fill('input[name="email"]', "e2e_owner1@srisadan.local")
                        owner_page.fill('input[name="phone"]', "9800001001")
                        owner_page.select_option('select[name="role"]', "owner")
                        owner_page.fill('input[name="password"]', "OwnerPass!123")
                        owner_page.fill('input[name="confirmation"]', "OwnerPass!123")
                        owner_page.check('input[type="checkbox"]')
                        owner_page.click('button[type="submit"]')

                        owner_page.wait_for_selector('input[name="otp"]')
                        owner_otp = read_latest_otp(email_dir, "e2e_owner1@srisadan.local", t0)
                        owner_page.fill('input[name="otp"]', owner_otp)
                        owner_page.click('button:has-text("Verify email")')
                        owner_page.wait_for_selector("text=Your email is verified")

                        owner_page.goto(f"{FRONTEND_URL}/login", wait_until="load")
                        owner_page.fill('input[name="identity"]', "e2e_owner1@srisadan.local")
                        owner_page.fill('input[name="password"]', "OwnerPass!123")
                        owner_page.select_option('select[name="role"]', "owner")
                        owner_page.click('button[type="submit"]')
                        owner_page.wait_for_url("**/owner/dashboard")
                        owner_page.wait_for_selector("text=Submit your hostel to get started")

                        owner_page.goto(f"{FRONTEND_URL}/list-your-hostel", wait_until="load")
                        owner_page.fill('input[name="hostel"]', "Sri Sadan E2E Residency")
                        owner_page.fill('input[name="city"]', "Hyderabad")
                        owner_page.fill('input[name="area"]', "Madhapur")
                        owner_page.select_option('select[name="type"]', "Girls")
                        owner_page.fill('input[name="rent"]', "10500")
                        owner_page.fill('textarea[name="address"]', "Plot 21, Cyber Hills, Madhapur, Hyderabad 500081")
                        owner_page.click('button:has-text("Submit hostel listing")')
                        owner_page.wait_for_url("**/owner/dashboard")
                        owner_page.wait_for_selector("text=Pending physical verification")

                        owner_page.goto(f"{FRONTEND_URL}/owner/rooms", wait_until="load")
                        owner_page.click('button:has-text("Add floor")')
                        owner_page.wait_for_selector('button:has-text("Remove Floor 1")')
                        owner_page.click('button:has-text("Add room")')
                        owner_page.fill('input[placeholder="e.g. 101"]', "101")
                        owner_page.fill('input[placeholder="e.g. 11200"]', "14500")
                        num_inputs = owner_page.locator('form input[type="number"]')
                        num_inputs.nth(0).fill("2")
                        num_inputs.nth(1).fill("2")
                        owner_page.click('button:has-text("Save room")')
                        owner_page.wait_for_selector("text=2 sharing")

                        owner_page.goto(f"{FRONTEND_URL}/owner/facilities", wait_until="load")
                        owner_page.locator('input[type="checkbox"]').first.check()
                        owner_page.click('button:has-text("Save facilities")')
                        owner_page.wait_for_selector("text=Free Wi-Fi")

                        owner_page.goto(f"{FRONTEND_URL}/owner/food", wait_until="load")
                        owner_page.wait_for_selector('input[placeholder="Breakfast"]')
                        owner_page.locator('input[placeholder="Breakfast"]').first.fill("Masala Dosa & Chutney")
                        owner_page.click('button:has-text("Save food details")')
                        owner_page.wait_for_selector("text=Weekly food menu saved.")

                        owner_page.goto(f"{FRONTEND_URL}/owner/photos", wait_until="load")
                        owner_page.wait_for_selector("text=Listing gallery")
                        owner_page.fill('input[placeholder="e.g. Sunlit twin room"]', "E2E Twin Room")
                        owner_page.set_input_files('input[type="file"]', str(upload_img_path))
                        owner_page.wait_for_selector("text=E2E Twin Room")
                        print("[PASS] Workflow B: Owner onboarding & property setup")

                        # WORKFLOW C: Admin Physical Verification
                        admin_ctx = browser.new_context(viewport={"width": 1280, "height": 800})
                        admin_page = admin_ctx.new_page()
                        attach_listeners(admin_page, "admin")
                        admin_page.goto(f"{BACKEND_URL}/admin/login/", wait_until="load")
                        admin_page.fill('input[name="username"]', "e2e_admin@srisadan.local")
                        admin_page.fill('input[name="password"]', "AdminPassword!123")
                        admin_page.click('input[type="submit"]')
                        admin_page.wait_for_url("**/admin/")

                        admin_page.goto(f"{BACKEND_URL}/admin/hostels/hostel/", wait_until="load")
                        admin_page.wait_for_selector("text=Sri Sadan E2E Residency")
                        admin_page.check('input.action-select')
                        admin_page.select_option('select[name="action"]', "approve_hostels")
                        admin_page.click('button[name="index"]')
                        admin_page.wait_for_selector("text=1 hostel(s) approved and published.")
                        admin_ctx.close()
                        print("[PASS] Workflow C: Admin physical verification & approval")

                        # WORKFLOW A: Resident Discovery, Favourite, Booking & Mobile Check
                        t1 = time.time()
                        with res_page.expect_response(lambda r: "/api/v1/auth/refresh/" in r.url, timeout=30000):
                            res_page.goto(f"{FRONTEND_URL}/register", wait_until="load")
                        res_page.fill('input[name="name"]', "Ananya Rao")
                        res_page.fill('input[name="email"]', "e2e_resident@srisadan.local")
                        res_page.fill('input[name="phone"]', "9800001002")
                        res_page.select_option('select[name="role"]', "resident")
                        res_page.fill('input[name="password"]', "ResidentPass!123")
                        res_page.fill('input[name="confirmation"]', "ResidentPass!123")
                        res_page.check('input[type="checkbox"]')
                        res_page.click('button[type="submit"]')

                        res_page.wait_for_selector('input[name="otp"]')
                        res_otp = read_latest_otp(email_dir, "e2e_resident@srisadan.local", t1)
                        res_page.fill('input[name="otp"]', res_otp)
                        res_page.click('button:has-text("Verify email")')
                        res_page.wait_for_selector("text=Your email is verified")

                        res_page.goto(f"{FRONTEND_URL}/login", wait_until="load")
                        res_page.fill('input[name="identity"]', "e2e_resident@srisadan.local")
                        res_page.fill('input[name="password"]', "ResidentPass!123")
                        res_page.select_option('select[name="role"]', "resident")
                        res_page.click('button[type="submit"]')
                        res_page.wait_for_url("**/verified-listings")

                        res_page.wait_for_selector("text=Sri Sadan E2E Residency")
                        res_page.select_option('select[name="city"]', "Hyderabad")
                        res_page.select_option('select[name="type"]', "Girls")
                        res_page.click('button:has-text("Search stays")')
                        res_page.wait_for_selector("text=Sri Sadan E2E Residency")

                        res_page.click('button[aria-label="Save this stay"]')
                        res_page.wait_for_selector('button[aria-label="Remove from saved stays"]')

                        res_page.click('a:has-text("View stay")')
                        res_page.wait_for_url("**/hostels/**")
                        hostel_url = res_page.url
                        res_page.click('button[role="tab"]:has-text("Rooms & Sharing")')
                        res_page.wait_for_selector('h3:has-text("Twin sharing")')
                        res_page.click('button:has-text("Book now")')

                        res_page.click('button:has-text("My enquiries")')
                        res_page.wait_for_selector("text=Twin sharing")
                        res_page.click('button[aria-label="Close enquiries"]')

                        res_page.set_viewport_size({"width": 390, "height": 844})
                        res_page.goto(f"{FRONTEND_URL}/", wait_until="load")
                        res_page.wait_for_selector("text=Find Your Stay.")
                        res_page.goto(hostel_url, wait_until="load")
                        res_page.wait_for_selector("text=Sri Sadan E2E Residency")
                        res_page.set_viewport_size({"width": 1280, "height": 800})

                        res_page.click('button:has-text("Log out")')
                        print("[PASS] Workflow A: Resident discovery, favourite, booking & mobile check")

                        # WORKFLOW D: Owner Operations & CSV Export
                        owner_page.goto(f"{FRONTEND_URL}/owner/bookings", wait_until="load")
                        owner_page.wait_for_selector("text=Ananya Rao")
                        owner_page.click('button:has-text("Confirm")')
                        owner_page.wait_for_selector("text=Confirmed")

                        owner_page.goto(f"{FRONTEND_URL}/owner/beds", wait_until="load")
                        owner_page.wait_for_selector("text=0 / 2")
                        owner_page.click('button[aria-label="Increase occupied beds in room 101"]')
                        owner_page.wait_for_selector("text=1 / 2")

                        owner_page.goto(f"{FRONTEND_URL}/owner/rooms", wait_until="load")
                        owner_page.click('button:has-text("Edit")')
                        owner_page.locator('table input[type="number"]').fill("15000")
                        owner_page.click('button:has-text("Save")')
                        owner_page.wait_for_selector("text=₹15,000")

                        owner_page.goto(f"{FRONTEND_URL}/owner/updates", wait_until="load")
                        owner_page.fill('textarea[name="update"]', "E2E Solar water heater maintenance completed.")
                        owner_page.click('button:has-text("Post update")')
                        owner_page.wait_for_selector("text=E2E Solar water heater maintenance completed.")

                        owner_page.goto(f"{FRONTEND_URL}/owner/reports", wait_until="load")
                        with owner_page.expect_download() as dl_info:
                            owner_page.click('button:has-text("Export CSV")')
                        dl_path = dl_info.value.path()
                        csv_content = Path(dl_path).read_text(encoding="utf-8")
                        assert "101,1,2,2,1,1,15000.00" in csv_content, f"Unexpected CSV: {csv_content}"

                        owner_page.set_viewport_size({"width": 390, "height": 844})
                        owner_page.goto(f"{FRONTEND_URL}/owner/dashboard", wait_until="load")
                        owner_page.wait_for_selector("text=Good morning, owner")
                        owner_page.set_viewport_size({"width": 1280, "height": 800})
                        print("[PASS] Workflow D: Owner operations & CSV export")
                    elif workflow == "E":
                        with owner_page.expect_response(lambda r: "/api/v1/auth/refresh/" in r.url, timeout=30000):
                            owner_page.goto(f"{FRONTEND_URL}/login", wait_until="load")
                        owner_page.fill('input[name="identity"]', "e2e_owner1@srisadan.local")
                        owner_page.fill('input[name="password"]', "OwnerPass!123")
                        owner_page.select_option('select[name="role"]', "owner")
                        owner_page.click('button[type="submit"]')
                        owner_page.wait_for_url("**/owner/dashboard")

                    if workflow in {"all", "E"}:
                        owner_page.reload(wait_until="load")
                        owner_page.wait_for_selector("text=1/2 beds")

                        backend_proc.terminate()
                        backend_proc.wait(timeout=10)
                        backend_proc = start_backend(env)

                        owner_page.goto(f"{FRONTEND_URL}/owner/settings", wait_until="load")
                        owner_page.click('button:has-text("Log out of owner workspace")')
                        owner_page.wait_for_url("**/login")
                        owner_page.fill('input[name="identity"]', "e2e_owner1@srisadan.local")
                        owner_page.fill('input[name="password"]', "OwnerPass!123")
                        owner_page.select_option('select[name="role"]', "owner")
                        owner_page.click('button[type="submit"]')
                        owner_page.wait_for_url("**/owner/dashboard")
                        owner_page.wait_for_selector("text=1/2 beds")
                        owner_page.wait_for_selector("text=E2E Solar water heater maintenance completed.")
                        print("[PASS] Workflow E: Persistence across refresh, relogin, and backend restart")

                    if workflow in {"all", "F"}:
                        owner2_ctx = browser.new_context(viewport={"width": 1280, "height": 800})
                        owner2_page = owner2_ctx.new_page()
                        attach_listeners(owner2_page, "owner2")
                        t2 = time.time()
                        with owner2_page.expect_response(lambda r: "/api/v1/auth/refresh/" in r.url, timeout=30000):
                            owner2_page.goto(f"{FRONTEND_URL}/register", wait_until="load")
                        owner2_page.fill('input[name="name"]', "Second Owner")
                        owner2_page.fill('input[name="email"]', "e2e_owner2@srisadan.local")
                        owner2_page.fill('input[name="phone"]', "9800001003")
                        owner2_page.select_option('select[name="role"]', "owner")
                        owner2_page.fill('input[name="password"]', "Owner2Pass!123")
                        owner2_page.fill('input[name="confirmation"]', "Owner2Pass!123")
                        owner2_page.check('input[type="checkbox"]')
                        owner2_page.click('button[type="submit"]')
                        owner2_page.wait_for_selector('input[name="otp"]')
                        owner2_otp = read_latest_otp(email_dir, "e2e_owner2@srisadan.local", t2)
                        owner2_page.fill('input[name="otp"]', owner2_otp)
                        owner2_page.click('button:has-text("Verify email")')
                        owner2_page.wait_for_selector("text=Your email is verified")

                        owner2_page.goto(f"{FRONTEND_URL}/login", wait_until="load")
                        owner2_page.fill('input[name="identity"]', "e2e_owner2@srisadan.local")
                        owner2_page.fill('input[name="password"]', "Owner2Pass!123")
                        owner2_page.select_option('select[name="role"]', "owner")
                        owner2_page.click('button[type="submit"]')
                        owner2_page.wait_for_url("**/owner/dashboard")
                        owner2_page.wait_for_selector("text=Submit your hostel to get started")
                        owner2_ctx.close()

                        st1, owner1_auth = api_request(
                            "POST",
                            "/api/v1/auth/login/",
                            {"identity": "e2e_owner1@srisadan.local", "password": "OwnerPass!123", "role": "owner", "remember": False},
                        )
                        assert st1 == 200 and owner1_auth and owner1_auth.get("access_token"), f"Owner1 API login failed: {st1}"
                        owner1_token = owner1_auth["access_token"]
                        st_r, rooms_payload = api_request("GET", "/api/v1/owner/rooms/", token=owner1_token)
                        st_b, bookings_payload = api_request("GET", "/api/v1/owner/bookings/", token=owner1_token)
                        assert st_r == 200 and st_b == 200
                        room_list = rooms_payload if isinstance(rooms_payload, list) else rooms_payload.get("results", [])
                        booking_list = bookings_payload if isinstance(bookings_payload, list) else bookings_payload.get("results", [])
                        owner1_room_id = room_list[0]["id"]
                        owner1_booking_id = booking_list[0]["id"]

                        st2, owner2_auth = api_request(
                            "POST",
                            "/api/v1/auth/login/",
                            {"identity": "e2e_owner2@srisadan.local", "password": "Owner2Pass!123", "role": "owner", "remember": False},
                        )
                        assert st2 == 200 and owner2_auth and owner2_auth.get("access_token"), f"Owner2 API login failed: {st2}"
                        owner2_token = owner2_auth["access_token"]

                        st_p, _ = api_request("PATCH", "/api/v1/owner/profile/", {"name": "Hacked"}, token=owner2_token)
                        st_rm, _ = api_request("PATCH", f"/api/v1/owner/rooms/{owner1_room_id}/", {"monthly_rent": 1}, token=owner2_token)
                        st_occ, _ = api_request("PATCH", f"/api/v1/owner/rooms/{owner1_room_id}/occupancy/", {"delta": 1}, token=owner2_token)
                        st_bk, _ = api_request("PATCH", f"/api/v1/owner/bookings/{owner1_booking_id}/status/", {"status": "cancelled"}, token=owner2_token)
                        for code_val, label in [(st_p, "profile"), (st_rm, "room"), (st_occ, "occupancy"), (st_bk, "booking")]:
                            assert code_val in (403, 404), f"Cross-owner {label} returned unexpected HTTP {code_val}"
                        print("[PASS] Workflow F: Cross-owner isolation verified in UI and API (403/404)")

                    if workflow in {"all", "G"}:
                        t3 = time.time()
                        with res_page.expect_response(lambda r: "/api/v1/auth/refresh/" in r.url, timeout=30000):
                            res_page.goto(f"{FRONTEND_URL}/forgot-password", wait_until="load")
                        res_page.fill('input[name="identity"]', "e2e_resident@srisadan.local")
                        res_page.click('button:has-text("Send verification code")')
                        res_page.wait_for_selector('input[name="otp"]')
                        reset_otp = read_latest_otp(email_dir, "e2e_resident@srisadan.local", t3)
                        res_page.fill('input[name="otp"]', reset_otp)
                        res_page.click('button:has-text("Verify code")')
                        res_page.wait_for_url("**/create-password")
                        res_page.fill('input[name="password"]', "ResidentNew!999")
                        res_page.fill('input[name="confirmation"]', "ResidentNew!999")
                        res_page.click('button:has-text("Save new password")')
                        res_page.wait_for_selector("text=Your password has been updated")

                        res_page.goto(f"{FRONTEND_URL}/login", wait_until="load")
                        res_page.fill('input[name="identity"]', "e2e_resident@srisadan.local")
                        res_page.fill('input[name="password"]', "ResidentPass!123")
                        res_page.select_option('select[name="role"]', "resident")
                        res_page.click('button[type="submit"]')
                        res_page.wait_for_selector("text=Invalid email/phone or password")

                        res_page.fill('input[name="password"]', "ResidentNew!999")
                        res_page.click('button[type="submit"]')
                        res_page.wait_for_url("**/verified-listings")
                        print("[PASS] Workflow G: Password recovery end-to-end")

                    owner_ctx.close()
                    res_ctx.close()
                except Exception:
                    for lbl, pg in tracked_pages:
                        try:
                            if not pg.is_closed():
                                pg.screenshot(path=str(tmp_dir / f"fail_{lbl}.png"))
                                print(f"DEBUG [{lbl}] url={pg.url} body={pg.inner_text('body')[:400]!r}")
                        except Exception as diag_err:
                            print(f"DEBUG [{lbl}] diag failed: {diag_err}")
                    print("DEBUG nav_log[-20:]:", nav_log[-20:])
                    print("DEBUG api_log[-20:]:", api_log[-20:])
                    print("DEBUG http_failures:", http_failures[-15:])
                    print("DEBUG console_errors:", console_errors)
                    print("DEBUG page_errors:", page_errors)
                    print("DEBUG server_500s:", server_500s)
                    raise
                finally:
                    browser.close()

            assert not page_errors, f"Uncaught page errors: {page_errors}"
            assert not console_errors, f"Console errors: {console_errors}"
            assert not server_500s, f"Server 500 responses: {server_500s}"
            print("[PASS] Zero uncaught page errors, console errors, or 500 responses!")
        finally:
            backend_proc.terminate()
            frontend_proc.terminate()
            try:
                backend_proc.wait(timeout=5)
            except Exception:
                backend_proc.kill()
            try:
                frontend_proc.wait(timeout=5)
            except Exception:
                frontend_proc.kill()
            subprocess.run(
                [DROPDB_EXE, "-h", E2E_DB_HOST, "-p", E2E_DB_PORT, "-U", E2E_DB_USER, "--if-exists", E2E_DB_NAME],
                check=False,
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run full-stack Playwright E2E workflows for SRI SADAN.")
    parser.add_argument("--workflow", default="all", choices=["all", "E", "F", "G"], help="Run complete suite or isolated late workflow.")
    args = parser.parse_args()
    run_e2e(args.workflow)
