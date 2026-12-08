"""Authentication, OTP, and token management services."""

from datetime import timedelta
import hashlib
import hmac
import secrets
from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import transaction
from django.db.models import F, Q
from django.utils import timezone
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from users.models import OTPChallenge, OTPPurpose, PasswordResetGrant, User
from users.validators import normalize_email_address, normalize_phone_number


def _hash_secret(value: str) -> str:
    return hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        value.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def generate_otp_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def find_user_by_identity(identity: str) -> User | None:
    raw = identity.strip()
    if not raw:
        return None
    if "@" in raw:
        return User.objects.filter(email=normalize_email_address(raw)).first()
    try:
        normalized_phone = normalize_phone_number(raw)
        return User.objects.filter(phone=normalized_phone).first()
    except DjangoValidationError:
        return User.objects.filter(Q(email=raw.lower()) | Q(phone=raw)).first()


class OTPCooldownError(Exception):
    def __init__(self, retry_after_seconds: int):
        self.retry_after_seconds = retry_after_seconds
        super().__init__(f"Please wait {retry_after_seconds} seconds before requesting another code.")


@transaction.atomic
def issue_otp_challenge(user: User, purpose: str) -> OTPChallenge:
    now = timezone.now()
    cooldown = getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 60)
    latest = (
        OTPChallenge.objects.filter(user=user, purpose=purpose)
        .order_by("-created_at")
        .first()
    )
    if latest is not None:
        elapsed = (now - latest.created_at).total_seconds()
        if elapsed < cooldown and not latest.is_used and latest.invalidated_at is None:
            raise OTPCooldownError(int(cooldown - elapsed) + 1)

    # Invalidate older active challenges for the same purpose
    OTPChallenge.objects.filter(
        user=user,
        purpose=purpose,
        is_used=False,
        invalidated_at__isnull=True,
    ).update(invalidated_at=now)

    code = generate_otp_code()
    expiry_seconds = getattr(settings, "OTP_EXPIRY_SECONDS", 300)
    max_attempts = getattr(settings, "OTP_MAX_ATTEMPTS", 5)

    challenge = OTPChallenge.objects.create(
        user=user,
        purpose=purpose,
        code_hash=_hash_secret(f"{user.id}:{purpose}:{code}"),
        expires_at=now + timedelta(seconds=expiry_seconds),
        max_attempts=max_attempts,
    )

    subject = (
        "SRI SADAN – Verify your email address"
        if purpose == OTPPurpose.EMAIL_VERIFICATION
        else "SRI SADAN – Password reset verification code"
    )
    minutes = max(1, expiry_seconds // 60)
    body = (
        f"Hello {user.full_name},\n\n"
        f"Your SRI SADAN verification code is: {code}\n\n"
        f"This code expires in {minutes} minute(s) and can only be used once.\n"
        f"If you did not request this, you can safely ignore this email.\n"
    )
    send_mail(
        subject=subject,
        message=body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
    )
    return challenge


class OTPVerificationError(Exception):
    def __init__(self, message: str, code: str = "invalid_otp"):
        self.message = message
        self.code = code
        super().__init__(message)


def verify_otp_challenge(user: User, purpose: str, otp_code: str) -> OTPChallenge:
    now = timezone.now()
    challenge = (
        OTPChallenge.objects.filter(
            user=user,
            purpose=purpose,
            is_used=False,
            invalidated_at__isnull=True,
        )
        .order_by("-created_at")
        .first()
    )
    if challenge is None:
        raise OTPVerificationError("Invalid or expired verification code.", code="invalid_otp")
    if now >= challenge.expires_at:
        OTPChallenge.objects.filter(
            id=challenge.id,
            is_used=False,
            invalidated_at__isnull=True,
        ).update(invalidated_at=now)
        raise OTPVerificationError("This verification code has expired. Please request a new one.", code="otp_expired")
    if challenge.attempts >= challenge.max_attempts:
        OTPChallenge.objects.filter(
            id=challenge.id,
            is_used=False,
            invalidated_at__isnull=True,
        ).update(invalidated_at=now)
        raise OTPVerificationError("Too many incorrect attempts. Please request a new code.", code="otp_attempts_exceeded")

    expected_hash = _hash_secret(f"{user.id}:{purpose}:{otp_code.strip()}")
    if not hmac.compare_digest(challenge.code_hash, expected_hash):
        updated = OTPChallenge.objects.filter(
            id=challenge.id,
            is_used=False,
            invalidated_at__isnull=True,
            attempts__lt=F("max_attempts"),
        ).update(attempts=F("attempts") + 1)
        if updated == 0:
            raise OTPVerificationError("Invalid or expired verification code.", code="invalid_otp")
        challenge.refresh_from_db(fields=["attempts", "max_attempts"])
        if challenge.attempts >= challenge.max_attempts:
            OTPChallenge.objects.filter(
                id=challenge.id,
                is_used=False,
                invalidated_at__isnull=True,
            ).update(invalidated_at=now)
            raise OTPVerificationError("Too many incorrect attempts. Please request a new code.", code="otp_attempts_exceeded")
        raise OTPVerificationError("The verification code does not match.", code="invalid_otp")

    consumed = OTPChallenge.objects.filter(
        id=challenge.id,
        is_used=False,
        invalidated_at__isnull=True,
        expires_at__gt=now,
        attempts__lt=F("max_attempts"),
    ).update(is_used=True)
    if consumed == 0:
        raise OTPVerificationError("Invalid or expired verification code.", code="invalid_otp")
    challenge.is_used = True
    return challenge


@transaction.atomic
def create_password_reset_grant(user: User) -> tuple[str, PasswordResetGrant]:
    now = timezone.now()
    PasswordResetGrant.objects.filter(user=user, is_used=False).update(is_used=True)
    raw_token = secrets.token_urlsafe(32)
    ttl = getattr(settings, "PASSWORD_RESET_GRANT_EXPIRY_SECONDS", 600)
    grant = PasswordResetGrant.objects.create(
        user=user,
        token_hash=_hash_secret(raw_token),
        expires_at=now + timedelta(seconds=ttl),
    )
    return raw_token, grant


@transaction.atomic
def consume_password_reset_grant(raw_token: str, new_password: str) -> User:
    now = timezone.now()
    token_hash = _hash_secret(raw_token.strip())
    consumed = PasswordResetGrant.objects.filter(
        token_hash=token_hash,
        is_used=False,
        expires_at__gt=now,
    ).update(is_used=True)
    if consumed == 0:
        raise OTPVerificationError("Your password reset session is invalid or has expired.", code="invalid_reset_grant")

    grant = PasswordResetGrant.objects.select_related("user").get(token_hash=token_hash)
    user = grant.user
    if not user.is_active:
        raise OTPVerificationError("This account is inactive.", code="account_inactive")

    user.set_password(new_password)
    user.save(update_fields=["password", "updated_at"])

    revoke_all_user_refresh_tokens(user)
    return user


def revoke_all_user_refresh_tokens(user: User) -> None:
    """Blacklist all outstanding refresh tokens for the user."""
    tokens = OutstandingToken.objects.filter(user=user)
    for token in tokens:
        BlacklistedToken.objects.get_or_create(token=token)


def issue_jwt_tokens_for_user(user: User, remember: bool = True) -> tuple[str, str, int | None]:
    """Return (access_token, refresh_token, cookie_max_age_seconds)."""
    refresh = RefreshToken.for_user(user)
    refresh["role"] = user.role
    refresh["remember"] = bool(remember)
    if remember:
        days = getattr(settings, "JWT_REFRESH_DAYS", 14)
        refresh.set_exp(lifetime=timedelta(days=days))
        cookie_max_age = days * 24 * 60 * 60
    else:
        days = getattr(settings, "JWT_SESSION_REFRESH_DAYS", 1)
        refresh.set_exp(lifetime=timedelta(days=days))
        cookie_max_age = None
    return str(refresh.access_token), str(refresh), cookie_max_age
