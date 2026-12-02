"""Authentication and account recovery views."""

from django.conf import settings
from django.middleware.csrf import CsrfViewMiddleware, get_token
from django.utils import timezone
from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework import status
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from users.models import OTPPurpose, User
from users.serializers import (
    EmailVerificationSendSerializer,
    EmailVerificationVerifySerializer,
    ForgotPasswordSerializer,
    LoginSerializer,
    RegisterSerializer,
    ResetPasswordSerializer,
    UserPublicSerializer,
    VerifyOTPSerializer,
)
from users.services import (
    OTPCooldownError,
    OTPVerificationError,
    consume_password_reset_grant,
    create_password_reset_grant,
    find_user_by_identity,
    issue_jwt_tokens_for_user,
    issue_otp_challenge,
    verify_otp_challenge,
)
from users.throttles import LoginRateThrottle, OTPSendRateThrottle, OTPVerifyRateThrottle


def _enforce_csrf(request) -> None:
    """Explicitly validate CSRF for cookie-authenticated endpoints."""
    csrf_middleware = CsrfViewMiddleware(lambda req: None)
    csrf_middleware.process_request(request)
    reason = csrf_middleware.process_view(request, None, (), {})
    if reason:
        raise PermissionDenied("CSRF verification failed.")


def _set_refresh_cookie(response: Response, refresh_token: str, max_age: int | None) -> None:
    response.set_cookie(
        key=settings.AUTH_REFRESH_COOKIE_NAME,
        value=refresh_token,
        max_age=max_age,
        httponly=True,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
        path=settings.AUTH_COOKIE_PATH,
    )


def _clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        key=settings.AUTH_REFRESH_COOKIE_NAME,
        path=settings.AUTH_COOKIE_PATH,
        samesite=settings.AUTH_COOKIE_SAMESITE,
    )


class CsrfCookieView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = []

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        token = get_token(request)
        return Response({"csrf_token": token}, status=status.HTTP_200_OK)


class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [OTPSendRateThrottle]

    @extend_schema(request=RegisterSerializer, responses={201: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = User.objects.create_user(
            email=data["email"],
            phone=data["phone"],
            full_name=data["full_name"],
            password=data["password"],
            role=data["role"],
            is_email_verified=False,
            terms_accepted_at=timezone.now(),
        )

        verification_sent = True
        try:
            issue_otp_challenge(user, OTPPurpose.EMAIL_VERIFICATION)
        except Exception:
            verification_sent = False

        get_token(request)
        return Response(
            {
                "user": UserPublicSerializer(user).data,
                "verification_required": settings.EMAIL_VERIFICATION_REQUIRED,
                "verification_sent": verification_sent,
                "message": (
                    "Account created. Please verify your email address using the 6-digit code sent to your email."
                    if verification_sent
                    else "Account created. Please request a verification code to verify your email address."
                ),
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]

    @extend_schema(request=LoginSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = find_user_by_identity(data["identity"])
        if user is None or not user.check_password(data["password"]):
            raise AuthenticationFailed("Invalid email/phone or password.")

        if not user.is_active:
            raise AuthenticationFailed("This account is inactive.")

        if user.role != data["role"]:
            return Response(
                {
                    "code": "role_mismatch",
                    "message": "The selected account type does not match this account.",
                    "errors": {"role": ["Please select the account type registered with these credentials."]},
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        if settings.EMAIL_VERIFICATION_REQUIRED and not user.is_email_verified:
            return Response(
                {
                    "code": "email_not_verified",
                    "message": "Please verify your email address before logging in.",
                    "errors": {"email": ["Email verification is required."]},
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        access_token, refresh_token, max_age = issue_jwt_tokens_for_user(
            user, remember=data.get("remember", True)
        )
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])

        get_token(request)
        response = Response(
            {
                "access_token": access_token,
                "user": UserPublicSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )
        _set_refresh_cookie(response, refresh_token, max_age)
        return response


class RefreshTokenView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(request=None, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        _enforce_csrf(request)
        raw_refresh = request.COOKIES.get(settings.AUTH_REFRESH_COOKIE_NAME)
        if not raw_refresh:
            raise AuthenticationFailed("Refresh session is missing or expired.")

        try:
            old_token = RefreshToken(raw_refresh)
            user_id = old_token.get("user_id")
            remember = bool(old_token.get("remember", True))
            user = User.objects.filter(id=user_id).first()
            if user is None or not user.is_active:
                raise AuthenticationFailed("User account is inactive or unavailable.")
            old_token.blacklist()
        except TokenError:
            response = Response(
                {"code": "token_invalid", "message": "Session expired. Please log in again.", "errors": {}},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            _clear_refresh_cookie(response)
            return response

        access_token, new_refresh, max_age = issue_jwt_tokens_for_user(user, remember=remember)
        response = Response(
            {
                "access_token": access_token,
                "user": UserPublicSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )
        _set_refresh_cookie(response, new_refresh, max_age)
        return response


class LogoutView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(request=None, responses={204: None})
    def post(self, request):
        _enforce_csrf(request)
        raw_refresh = request.COOKIES.get(settings.AUTH_REFRESH_COOKIE_NAME)
        if raw_refresh:
            try:
                token = RefreshToken(raw_refresh)
                token.blacklist()
            except TokenError:
                pass
        response = Response(status=status.HTTP_204_NO_CONTENT)
        _clear_refresh_cookie(response)
        return response


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: UserPublicSerializer})
    def get(self, request):
        get_token(request)
        return Response(UserPublicSerializer(request.user).data, status=status.HTTP_200_OK)


class SendEmailVerificationView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [OTPSendRateThrottle]

    @extend_schema(request=EmailVerificationSendSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = EmailVerificationSendSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]
        user = User.objects.filter(email=email, is_active=True).first()
        if user and not user.is_email_verified:
            try:
                issue_otp_challenge(user, OTPPurpose.EMAIL_VERIFICATION)
            except OTPCooldownError as exc:
                return Response(
                    {"code": "otp_cooldown", "message": str(exc), "errors": {}},
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )
        return Response(
            {"message": "If an unverified account exists for this email, a verification code has been sent."},
            status=status.HTTP_200_OK,
        )


class VerifyEmailView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [OTPVerifyRateThrottle]

    @extend_schema(request=EmailVerificationVerifySerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = EmailVerificationVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]
        otp = serializer.validated_data["otp"]

        user = User.objects.filter(email=email, is_active=True).first()
        if user is None:
            return Response(
                {"code": "invalid_otp", "message": "Invalid or expired verification code.", "errors": {}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if user.is_email_verified:
            return Response(
                {"message": "Email address is already verified.", "is_email_verified": True},
                status=status.HTTP_200_OK,
            )

        try:
            verify_otp_challenge(user, OTPPurpose.EMAIL_VERIFICATION, otp)
        except OTPVerificationError as exc:
            return Response(
                {"code": exc.code, "message": exc.message, "errors": {"otp": [exc.message]}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.is_email_verified = True
        user.save(update_fields=["is_email_verified", "updated_at"])
        return Response(
            {"message": "Email address verified successfully.", "is_email_verified": True},
            status=status.HTTP_200_OK,
        )


class ForgotPasswordView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [OTPSendRateThrottle]

    @extend_schema(request=ForgotPasswordSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = find_user_by_identity(serializer.validated_data["identity"])
        if user and user.is_active:
            try:
                issue_otp_challenge(user, OTPPurpose.PASSWORD_RESET)
            except OTPCooldownError as exc:
                return Response(
                    {"code": "otp_cooldown", "message": str(exc), "errors": {}},
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )

        return Response(
            {
                "message": (
                    "If an account matches those details, a 6-digit password reset code "
                    "has been sent to the registered email address."
                )
            },
            status=status.HTTP_200_OK,
        )


class VerifyPasswordResetOTPView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [OTPVerifyRateThrottle]

    @extend_schema(request=VerifyOTPSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = VerifyOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = find_user_by_identity(serializer.validated_data["identity"])
        if user is None or not user.is_active:
            return Response(
                {"code": "invalid_otp", "message": "Invalid or expired verification code.", "errors": {"otp": ["Invalid or expired verification code."]}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            verify_otp_challenge(user, OTPPurpose.PASSWORD_RESET, serializer.validated_data["otp"])
        except OTPVerificationError as exc:
            return Response(
                {"code": exc.code, "message": exc.message, "errors": {"otp": [exc.message]}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_token, grant = create_password_reset_grant(user)
        return Response(
            {
                "reset_token": raw_token,
                "expires_at": grant.expires_at.isoformat(),
                "message": "Code verified. You may now set a new password.",
            },
            status=status.HTTP_200_OK,
        )


class ResetPasswordView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [OTPVerifyRateThrottle]

    @extend_schema(request=ResetPasswordSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            consume_password_reset_grant(
                serializer.validated_data["reset_token"],
                serializer.validated_data["password"],
            )
        except OTPVerificationError as exc:
            return Response(
                {"code": exc.code, "message": exc.message, "errors": {"reset_token": [exc.message]}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        response = Response(
            {"message": "Password updated successfully. Please log in with your new password."},
            status=status.HTTP_200_OK,
        )
        _clear_refresh_cookie(response)
        return response
