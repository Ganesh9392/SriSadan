"""Image validation, sanitization, and signed media URL helpers."""

from io import BytesIO
import uuid
from django.core.files.base import ContentFile
from django.core.signing import BadSignature, SignatureExpired, TimestampSigner
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework import serializers

MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_DIMENSION_PX = 6000
MIN_DIMENSION_PX = 10
OUTPUT_MAX_EDGE = 1600
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}

_SIGNER = TimestampSigner(salt="srisadan.private.media")


def validate_and_sanitize_image(uploaded_file) -> ContentFile:
    """Validate uploaded file bytes via Pillow, strip metadata, and return sanitized JPEG/PNG/WebP ContentFile."""
    if uploaded_file is None:
        raise serializers.ValidationError("Please select an image file to upload.")

    if uploaded_file.size > MAX_IMAGE_BYTES:
        raise serializers.ValidationError("Image file size must not exceed 5 MB.")

    try:
        uploaded_file.seek(0)
        raw_bytes = uploaded_file.read()
        with Image.open(BytesIO(raw_bytes)) as img:
            img.verify()

        with Image.open(BytesIO(raw_bytes)) as img:
            fmt = (img.format or "").upper()
            if fmt not in ALLOWED_FORMATS:
                raise serializers.ValidationError("Only JPEG, PNG, and WebP images are supported.")

            width, height = img.size
            if width < MIN_DIMENSION_PX or height < MIN_DIMENSION_PX:
                raise serializers.ValidationError("Image dimensions are too small.")
            if width > MAX_DIMENSION_PX or height > MAX_DIMENSION_PX:
                raise serializers.ValidationError("Image dimensions must not exceed 6000x6000 pixels.")

            # Transpose orientation and strip EXIF/ancillary metadata by re-encoding
            img = ImageOps.exif_transpose(img)
            if max(img.size) > OUTPUT_MAX_EDGE:
                img.thumbnail((OUTPUT_MAX_EDGE, OUTPUT_MAX_EDGE), Image.Resampling.LANCZOS)

            output = BytesIO()
            if fmt == "PNG" and img.mode in ("RGBA", "LA", "P"):
                clean = img.convert("RGBA")
                clean.save(output, format="PNG", optimize=True)
                ext = "png"
            elif fmt == "WEBP":
                clean = img.convert("RGBA" if "A" in img.mode else "RGB")
                clean.save(output, format="WEBP", quality=84)
                ext = "webp"
            else:
                clean = img.convert("RGB")
                clean.save(output, format="JPEG", quality=84, optimize=True)
                ext = "jpg"

            return ContentFile(output.getvalue(), name=f"{uuid.uuid4().hex}.{ext}")
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        if isinstance(exc, serializers.ValidationError):
            raise
        raise serializers.ValidationError("The uploaded file is not a valid image.")


def sign_media_path(file_name: str) -> str:
    return _SIGNER.sign(file_name)


def verify_media_signature(file_name: str, token: str, max_age: int = 3600) -> bool:
    try:
        unsigned = _SIGNER.unsign(token, max_age=max_age)
        return unsigned == file_name
    except (BadSignature, SignatureExpired):
        return False


def build_hostel_media_url(hostel, image_field, request=None, include_private_signature: bool = False) -> str:
    if not image_field:
        return ""
    file_name = image_field.name
    from hostels.models import VerificationStatus

    is_public = hostel.verification_status == VerificationStatus.APPROVED and hostel.is_active
    url = image_field.url
    if not is_public and include_private_signature and not url.startswith(("http://", "https://")):
        separator = "&" if "?" in url else "?"
        url = f"{url}{separator}token={sign_media_path(file_name)}"
    if request is not None and url.startswith("/"):
        return request.build_absolute_uri(url)
    return url
