import { apiRequest, setAccessToken } from "@/lib/api/client";
import type { UserDto } from "@/lib/api/types";

export type RegisterInput = {
  full_name: string;
  email: string;
  phone: string;
  role: "resident" | "owner";
  password: string;
  confirmation: string;
  terms_accepted: boolean;
};

export type RegisterResponse = {
  user: UserDto;
  verification_required: boolean;
  verification_sent: boolean;
  message: string;
};

export type LoginInput = {
  identity: string;
  password: string;
  role: "resident" | "owner";
  remember: boolean;
};

export type AuthResponse = {
  access_token: string;
  user: UserDto;
};

export async function registerAccount(input: RegisterInput): Promise<RegisterResponse> {
  return await apiRequest<RegisterResponse>("/api/v1/auth/register/", {
    method: "POST",
    body: input,
    auth: false,
  });
}

export async function loginAccount(input: LoginInput): Promise<AuthResponse> {
  const data = await apiRequest<AuthResponse>("/api/v1/auth/login/", {
    method: "POST",
    body: input,
    auth: false,
  });
  setAccessToken(data.access_token);
  return data;
}

export async function logoutAccount(): Promise<void> {
  try {
    await apiRequest<void>("/api/v1/auth/logout/", {
      method: "POST",
      body: {},
      auth: false,
      csrf: true,
    });
  } finally {
    setAccessToken(null);
  }
}

export async function fetchMe(): Promise<UserDto> {
  return await apiRequest<UserDto>("/api/v1/auth/me/");
}

export async function sendEmailVerification(email: string): Promise<{ message: string }> {
  return await apiRequest<{ message: string }>("/api/v1/auth/email-verification/send/", {
    method: "POST",
    body: { email },
    auth: false,
  });
}

export async function verifyEmailOtp(
  email: string,
  otp: string,
): Promise<{ message: string; is_email_verified: boolean }> {
  return await apiRequest<{ message: string; is_email_verified: boolean }>(
    "/api/v1/auth/email-verification/verify/",
    {
      method: "POST",
      body: { email, otp },
      auth: false,
    },
  );
}

export async function requestPasswordResetOtp(identity: string): Promise<{ message: string }> {
  return await apiRequest<{ message: string }>("/api/v1/auth/forgot-password/", {
    method: "POST",
    body: { identity },
    auth: false,
  });
}

export async function verifyPasswordResetOtp(
  identity: string,
  otp: string,
): Promise<{ reset_token: string; expires_at: string; message: string }> {
  return await apiRequest<{ reset_token: string; expires_at: string; message: string }>(
    "/api/v1/auth/verify-otp/",
    {
      method: "POST",
      body: { identity, otp },
      auth: false,
    },
  );
}

export async function resetPasswordWithGrant(input: {
  reset_token: string;
  password: string;
  confirmation: string;
}): Promise<{ message: string }> {
  return await apiRequest<{ message: string }>("/api/v1/auth/reset-password/", {
    method: "POST",
    body: input,
    auth: false,
  });
}
