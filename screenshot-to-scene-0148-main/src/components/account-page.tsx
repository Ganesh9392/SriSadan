import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  loginAccount,
  registerAccount,
  requestPasswordResetOtp,
  resetPasswordWithGrant,
  sendEmailVerification,
  verifyEmailOtp,
  verifyPasswordResetOtp,
} from "@/lib/api/auth";
import { ApiClientError, formatApiErrorMessage } from "@/lib/api/client";
import { useAuth } from "@/lib/auth-context";

type AccountMode = "login" | "register" | "forgot" | "create-password";
const RESET_TOKEN_STORAGE_KEY = "srisadan_reset_grant";

const AUTH_PATHS = new Set(["/login", "/register", "/forgot-password", "/create-password"]);

function getRedirectParam(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const redirect = params.get("redirect");
  if (redirect && redirect.startsWith("/") && !redirect.startsWith("//")) {
    const pathname = redirect.split("?")[0] ?? "";
    if (!AUTH_PATHS.has(pathname)) {
      return redirect;
    }
  }
  return null;
}

export function AccountPage({ mode }: { mode: AccountMode }) {
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState<"send" | "verify">("send");
  const [identity, setIdentity] = useState("");
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [resetToken, setResetToken] = useState<string | null>(null);

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    setError("");
    setSuccess(false);
    setPendingVerifyEmail(null);
    setStep("send");
    if (mode === "create-password" && typeof window !== "undefined") {
      setResetToken(window.sessionStorage.getItem(RESET_TOKEN_STORAGE_KEY));
    }
  }, [mode]);

  const submitLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError("");
    const data = new FormData(event.currentTarget);
    const identityValue = String(data.get("identity") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const role = String(data.get("role") ?? "resident") === "owner" ? "owner" : "resident";
    const remember = Boolean(data.get("remember"));

    setSubmitting(true);
    try {
      const res = await loginAccount({ identity: identityValue, password, role, remember });
      setSession(res.access_token, res.user);
      toast.success("Welcome back to SRI SADAN.");
      const redirect = getRedirectParam();
      if (redirect) {
        void navigate({ to: redirect as never });
      } else {
        void navigate({
          to: res.user.role === "owner" ? "/owner/dashboard" : "/verified-listings",
        });
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "email_not_verified") {
        setError(err.message);
        if (identityValue.includes("@")) {
          setPendingVerifyEmail(identityValue.toLowerCase());
        }
      } else {
        setError(formatApiErrorMessage(err, "Unable to sign in."));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const submitRegister = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError("");
    const data = new FormData(event.currentTarget);
    const full_name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const confirmation = String(data.get("confirmation") ?? "");
    const role = String(data.get("role") ?? "resident") === "owner" ? "owner" : "resident";

    if (password.length < 8) {
      setError("Choose a password with at least 8 characters.");
      return;
    }
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerAccount({
        full_name,
        email,
        phone,
        role,
        password,
        confirmation,
        terms_accepted: true,
      });
      toast.success(res.message);
      if (res.verification_required) {
        setPendingVerifyEmail(res.user.email);
      } else {
        setSuccess(true);
      }
    } catch (err) {
      setError(formatApiErrorMessage(err, "Could not create your account."));
    } finally {
      setSubmitting(false);
    }
  };

  const submitEmailOtp = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || !pendingVerifyEmail) return;
    setError("");
    const data = new FormData(event.currentTarget);
    const otp = String(data.get("otp") ?? "").trim();
    setSubmitting(true);
    try {
      await verifyEmailOtp(pendingVerifyEmail, otp);
      setPendingVerifyEmail(null);
      setSuccess(true);
      toast.success("Email verified. You can now log in.");
    } catch (err) {
      setError(formatApiErrorMessage(err, "Could not verify the code."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendEmailOtp = async () => {
    if (!pendingVerifyEmail || submitting) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await sendEmailVerification(pendingVerifyEmail);
      toast.success(res.message);
    } catch (err) {
      setError(formatApiErrorMessage(err, "Could not resend verification code."));
    } finally {
      setSubmitting(false);
    }
  };

  const submitForgotSend = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || !identity.trim()) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await requestPasswordResetOtp(identity.trim());
      setStep("verify");
      toast.success(res.message);
    } catch (err) {
      setError(formatApiErrorMessage(err, "Could not send verification code."));
    } finally {
      setSubmitting(false);
    }
  };

  const submitForgotVerify = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError("");
    const data = new FormData(event.currentTarget);
    const otp = String(data.get("otp") ?? "").trim();
    setSubmitting(true);
    try {
      const res = await verifyPasswordResetOtp(identity.trim(), otp);
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(RESET_TOKEN_STORAGE_KEY, res.reset_token);
      }
      toast.success("Verification successful.");
      void navigate({ to: "/create-password" });
    } catch (err) {
      setError(formatApiErrorMessage(err, "The verification code could not be confirmed."));
    } finally {
      setSubmitting(false);
    }
  };

  const submitReset = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || !resetToken) return;
    setError("");
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") ?? "");
    const confirmation = String(data.get("confirmation") ?? "");
    if (password.length < 8 || password !== confirmation) {
      setError("Use at least 8 characters and make sure both passwords match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await resetPasswordWithGrant({
        reset_token: resetToken,
        password,
        confirmation,
      });
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem(RESET_TOKEN_STORAGE_KEY);
      }
      setResetToken(null);
      setSuccess(true);
      toast.success(res.message);
    } catch (err) {
      setError(formatApiErrorMessage(err, "Could not update your password."));
    } finally {
      setSubmitting(false);
    }
  };

  const titles: Record<AccountMode, { title: string; description: string }> = {
    login: { title: "Welcome back", description: "Sign in to pick up where you left off." },
    register: {
      title: "Make yourself at home",
      description: "Create an account to save stays and manage enquiries.",
    },
    forgot: {
      title: "Reset your password",
      description:
        "Enter your registered email or phone number to receive a 6-digit verification code via email.",
    },
    "create-password": {
      title: "Create a new password",
      description: "Choose a secure password for your SRI SADAN account.",
    },
  };

  return (
    <main className="min-h-screen bg-page-tint px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between">
          <Brand />
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"
          >
            <ArrowLeft className="size-4" />
            Back to home
          </Link>
        </div>
        <div className="mt-8 grid overflow-hidden rounded-lg border border-border bg-card shadow-soft lg:min-h-[640px] lg:grid-cols-[0.95fr_1.05fr]">
          <div className="relative hidden min-h-[580px] overflow-hidden lg:block">
            <img
              src="/images/sri-sadan-room.png"
              alt="A bright shared room at a SRI SADAN stay"
              className="absolute inset-0 size-full object-cover"
            />
            <div className="absolute inset-0 bg-primary/65" />
            <div className="relative flex h-full flex-col justify-end p-10 text-primary-foreground">
              <span className="grid size-12 place-items-center rounded-md bg-secondary text-secondary-foreground">
                <ShieldCheck className="size-6" />
              </span>
              <p className="mt-6 text-xs font-extrabold uppercase tracking-[0.12em]">
                SRI SADAN – Stays & Living
              </p>
              <p className="mt-3 max-w-md text-3xl font-extrabold leading-tight">
                Find your next chapter in a place that feels like yours.
              </p>
              <p className="mt-4 max-w-md text-sm leading-6 text-primary-foreground/85">
                Verified stays, clear monthly prices, and a little more peace of mind.
              </p>
            </div>
          </div>
          <div className="flex items-center justify-center p-5 sm:p-9 lg:p-12">
            <div className="w-full max-w-[440px]">
              <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary">
                {mode === "login"
                  ? "Your account"
                  : mode === "register"
                    ? "Join SRI SADAN"
                    : "Account support"}
              </p>
              <h1 className="mt-3 text-3xl font-extrabold text-foreground">{titles[mode].title}</h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {titles[mode].description}
              </p>

              {mode === "login" && !pendingVerifyEmail && (
                <form
                  method="post"
                  className="mt-7 space-y-4"
                  onSubmit={(event) => void submitLogin(event)}
                >
                  {error && (
                    <p role="alert" className="text-sm font-semibold text-destructive">
                      {error}
                    </p>
                  )}
                  <label className="grid gap-1.5 text-sm font-semibold">
                    Email or phone number
                    <Input
                      name="identity"
                      required
                      placeholder="Email or phone number"
                      autoComplete="username"
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm font-semibold">
                    Password
                    <span className="relative">
                      <Input
                        name="password"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={8}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        className="pr-12"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-1 top-1"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        onClick={() => setShowPassword((value) => !value)}
                      >
                        {showPassword ? <EyeOff /> : <Eye />}
                      </Button>
                    </span>
                  </label>
                  <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                    <label className="flex items-center gap-2 text-muted-foreground">
                      <input
                        type="checkbox"
                        name="remember"
                        defaultChecked
                        className="size-4 accent-primary"
                      />
                      Remember me
                    </label>
                    <Link to="/forgot-password" className="font-bold text-primary">
                      Forgot password?
                    </Link>
                  </div>
                  <label className="grid gap-1.5 text-sm font-semibold">
                    I am a
                    <select name="role" className="form-control">
                      <option value="resident">Looking for a stay</option>
                      <option value="owner">Property owner</option>
                    </select>
                  </label>
                  <Button
                    type="submit"
                    variant="secondary"
                    className="w-full"
                    disabled={!hydrated || submitting}
                  >
                    {submitting ? "Signing in..." : "Log in"}
                  </Button>
                  <p className="pt-1 text-center text-sm text-muted-foreground">
                    New to SRI SADAN?{" "}
                    <Link to="/register" className="font-bold text-primary">
                      Create an account
                    </Link>
                  </p>
                </form>
              )}

              {(mode === "register" || (mode === "login" && pendingVerifyEmail)) && (
                <div className="mt-7 space-y-4">
                  {success && (
                    <div
                      role="status"
                      className="rounded-md bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground"
                    >
                      Your email is verified and your account is ready.{" "}
                      <Link to="/login" className="underline">
                        Log in now
                      </Link>
                    </div>
                  )}
                  {error && (
                    <p role="alert" className="text-sm font-semibold text-destructive">
                      {error}
                    </p>
                  )}
                  {pendingVerifyEmail ? (
                    <form
                      method="post"
                      className="space-y-4"
                      onSubmit={(event) => void submitEmailOtp(event)}
                    >
                      <p className="text-sm text-muted-foreground">
                        Enter the 6-digit verification code sent to{" "}
                        <strong className="text-foreground">{pendingVerifyEmail}</strong>.
                      </p>
                      <label className="grid gap-1.5 text-sm font-semibold">
                        Email verification code
                        <Input
                          name="otp"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          required
                          placeholder="6-digit code"
                        />
                      </label>
                      <Button
                        type="submit"
                        variant="secondary"
                        className="w-full"
                        disabled={!hydrated || submitting}
                      >
                        {submitting ? "Verifying..." : "Verify email"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        disabled={!hydrated || submitting}
                        onClick={() => void handleResendEmailOtp()}
                      >
                        Resend code
                      </Button>
                    </form>
                  ) : !success ? (
                    <form
                      method="post"
                      className="space-y-4"
                      onSubmit={(event) => void submitRegister(event)}
                    >
                      <label className="grid gap-1.5 text-sm font-semibold">
                        Full name
                        <Input name="name" required autoComplete="name" placeholder="Your name" />
                      </label>
                      <label className="grid gap-1.5 text-sm font-semibold">
                        Email address
                        <Input
                          name="email"
                          type="email"
                          required
                          autoComplete="email"
                          placeholder="you@example.com"
                        />
                      </label>
                      <label className="grid gap-1.5 text-sm font-semibold">
                        Phone number
                        <Input
                          name="phone"
                          type="tel"
                          required
                          autoComplete="tel"
                          placeholder="+91 98765 43210"
                        />
                      </label>
                      <label className="grid gap-1.5 text-sm font-semibold">
                        I am a
                        <select name="role" className="form-control">
                          <option value="resident">Looking for a stay</option>
                          <option value="owner">Property owner</option>
                        </select>
                      </label>
                      <label className="grid gap-1.5 text-sm font-semibold">
                        Password
                        <Input
                          name="password"
                          type={showPassword ? "text" : "password"}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          placeholder="At least 8 characters"
                        />
                      </label>
                      <label className="grid gap-1.5 text-sm font-semibold">
                        Confirm password
                        <Input
                          name="confirmation"
                          type={showPassword ? "text" : "password"}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          placeholder="Enter it again"
                        />
                      </label>
                      <label className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
                        <input type="checkbox" required className="mt-1 size-4 accent-primary" />I
                        agree to the SRI SADAN terms of service and privacy policy.
                      </label>
                      <Button
                        type="submit"
                        variant="secondary"
                        className="w-full"
                        disabled={!hydrated || submitting}
                      >
                        {submitting ? "Creating account..." : "Create account"}
                      </Button>
                      <p className="text-center text-sm text-muted-foreground">
                        Already registered?{" "}
                        <Link to="/login" className="font-bold text-primary">
                          Log in
                        </Link>
                      </p>
                    </form>
                  ) : null}
                </div>
              )}

              {mode === "forgot" && (
                <div className="mt-7 space-y-4">
                  {error && (
                    <p role="alert" className="text-sm font-semibold text-destructive">
                      {error}
                    </p>
                  )}
                  {step === "send" ? (
                    <form
                      method="post"
                      className="space-y-4"
                      onSubmit={(event) => void submitForgotSend(event)}
                    >
                      <label className="grid gap-1.5 text-sm font-semibold">
                        Registered email or phone number
                        <Input
                          name="identity"
                          required
                          value={identity}
                          onChange={(event) => setIdentity(event.target.value)}
                          placeholder="you@example.com or +91 phone"
                          autoComplete="username"
                        />
                      </label>
                      <Button
                        type="submit"
                        variant="secondary"
                        className="w-full"
                        disabled={!hydrated || submitting}
                      >
                        {submitting ? "Sending..." : "Send verification code"}
                      </Button>
                    </form>
                  ) : (
                    <form
                      method="post"
                      className="space-y-4"
                      onSubmit={(event) => void submitForgotVerify(event)}
                    >
                      <p className="text-sm text-muted-foreground">
                        If an account matches{" "}
                        <strong className="text-foreground">{identity}</strong>, a 6-digit code was
                        sent to its registered email address.
                      </p>
                      <label className="grid gap-1.5 text-sm font-semibold">
                        One-time code
                        <Input
                          name="otp"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          required
                          placeholder="6-digit code"
                        />
                      </label>
                      <Button
                        type="submit"
                        variant="secondary"
                        className="w-full"
                        disabled={!hydrated || submitting}
                      >
                        {submitting ? "Verifying..." : "Verify code"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="w-full"
                        onClick={() => {
                          setStep("send");
                          setError("");
                        }}
                      >
                        Use another contact
                      </Button>
                    </form>
                  )}
                  <p className="text-center text-sm text-muted-foreground">
                    Remember your password?{" "}
                    <Link to="/login" className="font-bold text-primary">
                      Log in
                    </Link>
                  </p>
                </div>
              )}

              {mode === "create-password" && (
                <div className="mt-7 space-y-4">
                  {error && (
                    <p role="alert" className="text-sm font-semibold text-destructive">
                      {error}
                    </p>
                  )}
                  {success ? (
                    <div
                      role="status"
                      className="rounded-md bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground"
                    >
                      Your password has been updated.{" "}
                      <Link to="/login" className="underline">
                        Log in with your new password
                      </Link>
                    </div>
                  ) : !resetToken ? (
                    <div className="space-y-4 rounded-md border border-border bg-page-tint p-4">
                      <p className="text-sm text-muted-foreground">
                        A verified password reset session is required before choosing a new
                        password.
                      </p>
                      <Button variant="secondary" className="w-full" asChild>
                        <Link to="/forgot-password">Request a verification code</Link>
                      </Button>
                    </div>
                  ) : (
                    <form
                      method="post"
                      className="space-y-4"
                      onSubmit={(event) => void submitReset(event)}
                    >
                      <label className="grid gap-1.5 text-sm font-semibold">
                        New password
                        <span className="relative">
                          <Input
                            name="password"
                            type={showPassword ? "text" : "password"}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            placeholder="At least 8 characters"
                            className="pr-12"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="absolute right-1 top-1"
                            aria-label={showPassword ? "Hide password" : "Show password"}
                            onClick={() => setShowPassword((value) => !value)}
                          >
                            {showPassword ? <EyeOff /> : <Eye />}
                          </Button>
                        </span>
                      </label>
                      <label className="grid gap-1.5 text-sm font-semibold">
                        Confirm new password
                        <Input
                          name="confirmation"
                          type={showPassword ? "text" : "password"}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          placeholder="Enter it again"
                        />
                      </label>
                      <Button
                        type="submit"
                        variant="secondary"
                        className="w-full"
                        disabled={!hydrated || submitting}
                      >
                        <KeyRound className="size-4" />
                        {submitting ? "Saving..." : "Save new password"}
                      </Button>
                      <p className="text-center text-sm text-muted-foreground">
                        <Link to="/login" className="font-bold text-primary">
                          Return to log in
                        </Link>
                      </p>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
