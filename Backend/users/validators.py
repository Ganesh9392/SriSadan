"""Validation and normalization helpers for user identity fields."""

import re
from django.core.exceptions import ValidationError

PHONE_CLEAN_RE = re.compile(r"[\s\-().]+")
E164_RE = re.compile(r"^\+[1-9]\d{7,14}$")
INDIAN_LOCAL_RE = re.compile(r"^[6-9]\d{9}$")
INDIAN_NO_PLUS_RE = re.compile(r"^91([6-9]\d{9})$")


def normalize_email_address(email: str) -> str:
    return email.strip().lower()


def normalize_phone_number(phone: str) -> str:
    """Normalize phone numbers to E.164 format (defaulting 10-digit Indian mobiles to +91)."""
    cleaned = PHONE_CLEAN_RE.sub("", phone.strip())
    if cleaned.startswith("00"):
        cleaned = "+" + cleaned[2:]
    elif cleaned.startswith("0") and len(cleaned) == 11 and INDIAN_LOCAL_RE.match(cleaned[1:]):
        cleaned = "+91" + cleaned[1:]
    elif INDIAN_LOCAL_RE.match(cleaned):
        cleaned = "+91" + cleaned
    elif INDIAN_NO_PLUS_RE.match(cleaned):
        cleaned = "+" + cleaned

    if not E164_RE.match(cleaned):
        raise ValidationError("Enter a valid phone number (e.g. +91 98765 43210).")
    return cleaned
