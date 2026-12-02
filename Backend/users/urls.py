"""URL routing for users authentication endpoints."""

from django.urls import path
from users.views import (
    CsrfCookieView,
    ForgotPasswordView,
    LoginView,
    LogoutView,
    MeView,
    RefreshTokenView,
    RegisterView,
    ResetPasswordView,
    SendEmailVerificationView,
    VerifyEmailView,
    VerifyPasswordResetOTPView,
)

urlpatterns = [
    path("csrf/", CsrfCookieView.as_view(), name="auth-csrf"),
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("refresh/", RefreshTokenView.as_view(), name="auth-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", MeView.as_view(), name="auth-me"),
    path("email-verification/send/", SendEmailVerificationView.as_view(), name="auth-email-send"),
    path("email-verification/verify/", VerifyEmailView.as_view(), name="auth-email-verify"),
    path("forgot-password/", ForgotPasswordView.as_view(), name="auth-forgot-password"),
    path("verify-otp/", VerifyPasswordResetOTPView.as_view(), name="auth-verify-otp"),
    path("reset-password/", ResetPasswordView.as_view(), name="auth-reset-password"),
]
