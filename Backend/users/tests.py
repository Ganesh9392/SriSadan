"""Comprehensive authentication, JWT, CSRF, and OTP recovery tests."""

from datetime import timedelta
import re
from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from users.models import OTPChallenge, OTPPurpose, User, UserRole


def _extract_otp_from_email(email_msg) -> str:
    match = re.search(r"\b(\d{6})\b", email_msg.body)
    assert match is not None, f"Could not find 6-digit OTP in email body: {email_msg.body}"
    return match.group(1)


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    EMAIL_VERIFICATION_REQUIRED=True,
    REST_FRAMEWORK={
        "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework_simplejwt.authentication.JWTAuthentication"],
        "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
        "DEFAULT_THROTTLE_CLASSES": [],
        "DEFAULT_THROTTLE_RATES": {
            "anon": "1000/minute",
            "user": "1000/minute",
            "login": "1000/minute",
            "otp_send": "1000/minute",
            "otp_verify": "1000/minute",
            "contact": "1000/minute",
        },
        "EXCEPTION_HANDLER": "config.exceptions.custom_exception_handler",
    },
)
class AuthenticationTests(APITestCase):
    def setUp(self):
        cache.clear()
        mail.outbox.clear()

    def _register_user(self, email="resident@example.com", phone="9876543210", role="resident"):
        payload = {
            "full_name": "Aarav Mehta",
            "email": email,
            "phone": phone,
            "role": role,
            "password": "StrongPassword!123",
            "confirmation": "StrongPassword!123",
            "terms_accepted": True,
        }
        return self.client.post(reverse("auth-register"), payload, format="json")

    def test_valid_registration_and_email_verification_and_login(self):
        res = self._register_user()
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(mail.outbox), 1)
        otp = _extract_otp_from_email(mail.outbox[0])

        # Login before verification is blocked when EMAIL_VERIFICATION_REQUIRED=True
        login_before = self.client.post(
            reverse("auth-login"),
            {
                "identity": "resident@example.com",
                "password": "StrongPassword!123",
                "role": "resident",
                "remember": True,
            },
            format="json",
        )
        self.assertEqual(login_before.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(login_before.data["code"], "email_not_verified")

        # Verify email OTP
        verify_res = self.client.post(
            reverse("auth-email-verify"),
            {"email": "resident@example.com", "otp": otp},
            format="json",
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertTrue(verify_res.data["is_email_verified"])

        # Login with normalized phone succeeds
        login_res = self.client.post(
            reverse("auth-login"),
            {
                "identity": "+91 98765 43210",
                "password": "StrongPassword!123",
                "role": "resident",
                "remember": True,
            },
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.assertIn("access_token", login_res.data)
        self.assertIn("srisadan_refresh", login_res.cookies)

        # /me works with access token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_res.data['access_token']}")
        me_res = self.client.get(reverse("auth-me"))
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        self.assertEqual(me_res.data["email"], "resident@example.com")
        self.assertEqual(me_res.data["phone"], "+919876543210")

    def test_duplicate_email_phone_weak_password_and_invalid_role_rejected(self):
        self._register_user(email="dup@example.com", phone="+919811111111")

        # Duplicate email
        dup_email = self._register_user(email="DUP@example.com", phone="+919822222222")
        self.assertEqual(dup_email.status_code, status.HTTP_400_BAD_REQUEST)

        # Duplicate phone with different formatting
        dup_phone = self._register_user(email="other@example.com", phone="9811111111")
        self.assertEqual(dup_phone.status_code, status.HTTP_400_BAD_REQUEST)

        # Weak password
        weak = self.client.post(
            reverse("auth-register"),
            {
                "full_name": "Test User",
                "email": "weak@example.com",
                "phone": "9833333333",
                "role": "resident",
                "password": "password",
                "confirmation": "password",
                "terms_accepted": True,
            },
            format="json",
        )
        self.assertEqual(weak.status_code, status.HTTP_400_BAD_REQUEST)

        # Admin role cannot be registered publicly
        admin_attempt = self._register_user(email="hacker@example.com", phone="9844444444", role="admin")
        self.assertEqual(admin_attempt.status_code, status.HTTP_400_BAD_REQUEST)

    def test_login_wrong_password_and_role_mismatch(self):
        User.objects.create_user(
            email="owner@example.com",
            phone="+919855555555",
            full_name="Owner One",
            password="StrongPassword!123",
            role=UserRole.OWNER,
            is_email_verified=True,
        )

        wrong_pw = self.client.post(
            reverse("auth-login"),
            {"identity": "owner@example.com", "password": "WrongPassword!99", "role": "owner"},
            format="json",
        )
        self.assertEqual(wrong_pw.status_code, status.HTTP_401_UNAUTHORIZED)

        role_mismatch = self.client.post(
            reverse("auth-login"),
            {"identity": "owner@example.com", "password": "StrongPassword!123", "role": "resident"},
            format="json",
        )
        self.assertEqual(role_mismatch.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(role_mismatch.data["code"], "role_mismatch")

    def test_csrf_enforced_on_refresh_and_logout_with_rotation_and_blacklist(self):
        User.objects.create_user(
            email="res2@example.com",
            phone="+919866666666",
            full_name="Resident Two",
            password="StrongPassword!123",
            role=UserRole.RESIDENT,
            is_email_verified=True,
        )
        login_res = self.client.post(
            reverse("auth-login"),
            {"identity": "res2@example.com", "password": "StrongPassword!123", "role": "resident", "remember": False},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        old_refresh = login_res.cookies["srisadan_refresh"].value

        # Enforce CSRF checks (APIClient disables CSRF unless enforce_csrf_checks=True)
        from rest_framework.test import APIClient

        csrf_client = APIClient(enforce_csrf_checks=True)
        csrf_client.cookies["srisadan_refresh"] = old_refresh
        no_csrf = csrf_client.post(reverse("auth-refresh"))
        self.assertEqual(no_csrf.status_code, status.HTTP_403_FORBIDDEN)

        # Fetch CSRF token and refresh with rotation
        csrf_res = csrf_client.get(reverse("auth-csrf"))
        csrf_token = csrf_res.data["csrf_token"]
        refresh_res = csrf_client.post(
            reverse("auth-refresh"),
            {},
            HTTP_X_CSRFTOKEN=csrf_token,
        )
        self.assertEqual(refresh_res.status_code, status.HTTP_200_OK)
        new_refresh = refresh_res.cookies["srisadan_refresh"].value
        self.assertNotEqual(new_refresh, old_refresh)

        # Replaying old blacklisted refresh token fails
        csrf_client.cookies["srisadan_refresh"] = old_refresh
        replay_res = csrf_client.post(reverse("auth-refresh"), {}, HTTP_X_CSRFTOKEN=csrf_token)
        self.assertEqual(replay_res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Logout blacklists current refresh token
        csrf_client.cookies["srisadan_refresh"] = new_refresh
        logout_res = csrf_client.post(reverse("auth-logout"), {}, HTTP_X_CSRFTOKEN=csrf_token)
        self.assertEqual(logout_res.status_code, status.HTTP_204_NO_CONTENT)

    def test_password_recovery_otp_expiry_attempts_cooldown_and_token_revocation(self):
        user = User.objects.create_user(
            email="recover@example.com",
            phone="+919877777777",
            full_name="Recover User",
            password="OldPassword!123",
            role=UserRole.RESIDENT,
            is_email_verified=True,
        )

        # Log in first to create an active refresh token
        login_res = self.client.post(
            reverse("auth-login"),
            {"identity": "recover@example.com", "password": "OldPassword!123", "role": "resident"},
            format="json",
        )
        active_refresh = login_res.cookies["srisadan_refresh"].value

        # Unknown identity still returns generic 200 (no enumeration)
        unknown = self.client.post(
            reverse("auth-forgot-password"),
            {"identity": "nobody@example.com"},
            format="json",
        )
        self.assertEqual(unknown.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 0)

        # Real identity sends OTP
        fp_res = self.client.post(
            reverse("auth-forgot-password"),
            {"identity": "recover@example.com"},
            format="json",
        )
        self.assertEqual(fp_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        otp1 = _extract_otp_from_email(mail.outbox[0])

        # Immediate resend triggers cooldown 429
        cooldown_res = self.client.post(
            reverse("auth-forgot-password"),
            {"identity": "recover@example.com"},
            format="json",
        )
        self.assertEqual(cooldown_res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

        # Wrong OTP fails
        bad_otp = self.client.post(
            reverse("auth-verify-otp"),
            {"identity": "recover@example.com", "otp": "000000" if otp1 != "000000" else "111111"},
            format="json",
        )
        self.assertEqual(bad_otp.status_code, status.HTTP_400_BAD_REQUEST)

        # Expired OTP fails
        challenge = OTPChallenge.objects.get(user=user, purpose=OTPPurpose.PASSWORD_RESET)
        challenge.expires_at = timezone.now() - timedelta(seconds=10)
        challenge.save(update_fields=["expires_at"])
        expired_res = self.client.post(
            reverse("auth-verify-otp"),
            {"identity": "recover@example.com", "otp": otp1},
            format="json",
        )
        self.assertEqual(expired_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(expired_res.data["code"], "otp_expired")

        # Bypass cooldown timestamp to request a fresh OTP
        challenge.created_at = timezone.now() - timedelta(minutes=2)
        challenge.save(update_fields=["created_at"])

        fp_res2 = self.client.post(
            reverse("auth-forgot-password"),
            {"identity": "recover@example.com"},
            format="json",
        )
        self.assertEqual(fp_res2.status_code, status.HTTP_200_OK)
        otp2 = _extract_otp_from_email(mail.outbox[1])

        # Verify valid OTP returns single-use reset_token
        verify_ok = self.client.post(
            reverse("auth-verify-otp"),
            {"identity": "recover@example.com", "otp": otp2},
            format="json",
        )
        self.assertEqual(verify_ok.status_code, status.HTTP_200_OK)
        reset_token = verify_ok.data["reset_token"]

        # OTP reuse rejected
        reuse_otp = self.client.post(
            reverse("auth-verify-otp"),
            {"identity": "recover@example.com", "otp": otp2},
            format="json",
        )
        self.assertEqual(reuse_otp.status_code, status.HTTP_400_BAD_REQUEST)

        # Reset without valid token fails
        no_auth_reset = self.client.post(
            reverse("auth-reset-password"),
            {"reset_token": "forged-token", "password": "NewPassword!123", "confirmation": "NewPassword!123"},
            format="json",
        )
        self.assertEqual(no_auth_reset.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid reset succeeds
        reset_ok = self.client.post(
            reverse("auth-reset-password"),
            {"reset_token": reset_token, "password": "NewPassword!123", "confirmation": "NewPassword!123"},
            format="json",
        )
        self.assertEqual(reset_ok.status_code, status.HTTP_200_OK)

        # Old password fails, new password works, and prior refresh token was revoked
        old_login = self.client.post(
            reverse("auth-login"),
            {"identity": "recover@example.com", "password": "OldPassword!123", "role": "resident"},
            format="json",
        )
        self.assertEqual(old_login.status_code, status.HTTP_401_UNAUTHORIZED)

        new_login = self.client.post(
            reverse("auth-login"),
            {"identity": "recover@example.com", "password": "NewPassword!123", "role": "resident"},
            format="json",
        )
        self.assertEqual(new_login.status_code, status.HTTP_200_OK)

        # Prior refresh token was blacklisted
        self.client.cookies["srisadan_refresh"] = active_refresh
        csrf_token = self.client.get(reverse("auth-csrf")).data["csrf_token"]
        revoked_refresh = self.client.post(reverse("auth-refresh"), {}, HTTP_X_CSRFTOKEN=csrf_token)
        self.assertEqual(revoked_refresh.status_code, status.HTTP_401_UNAUTHORIZED)
