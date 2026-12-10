import type { UserDto } from "@/lib/api/types";

export const API_BASE_URL =
  (import.meta.env["VITE_API_BASE_URL"] as string | undefined)?.replace(/\/+$/, "") ||
  "https://ecogrid-api.duckdns.org";

export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    try {
      const parsed = new URL(API_BASE_URL);
      const pageHost = window.location.hostname;
      if (
        (pageHost === "localhost" && parsed.hostname === "127.0.0.1") ||
        (pageHost === "127.0.0.1" && parsed.hostname === "localhost")
      ) {
        parsed.hostname = pageHost;
        return parsed.toString().replace(/\/+$/, "");
      }
    } catch {
      // Fall back to configured API_BASE_URL
    }
  }
  return API_BASE_URL;
}

export type ApiErrorPayload = {
  code?: string;
  message?: string;
  errors?: Record<string, string[]>;
};

export class ApiClientError extends Error {
  status: number;
  code: string;
  errors: Record<string, string[]>;

  constructor(
    status: number,
    code: string,
    message: string,
    errors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

// In-memory access token only (never persisted to LocalStorage/SessionStorage).
let accessTokenMemory: string | null = null;
let inFlightRefresh: Promise<{ access_token: string; user: UserDto } | null> | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  accessTokenMemory = token;
}

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

export function registerUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorizedCallback = handler;
}

export function buildApiUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalized}`;
}

function getCookieValue(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

export async function ensureCsrfToken(): Promise<string> {
  const existing = getCookieValue("csrftoken");
  if (existing) return existing;
  const res = await fetch(buildApiUrl("/api/v1/auth/csrf/"), {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) {
    throw new ApiClientError(res.status, "csrf_error", "Could not initialize security token.");
  }
  const data = (await res.json()) as { csrf_token?: string };
  return getCookieValue("csrftoken") || data.csrf_token || "";
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  let payload: ApiErrorPayload = {};
  try {
    payload = (await response.json()) as ApiErrorPayload;
  } catch {
    // Non-JSON error body
  }
  const code = payload.code || `http_${response.status}`;
  const message =
    payload.message ||
    (response.status === 0
      ? "Unable to connect to the server."
      : `Request failed with status ${response.status}.`);
  const errors = payload.errors ?? {};
  return new ApiClientError(response.status, code, message, errors);
}

export async function refreshSession(): Promise<{ access_token: string; user: UserDto } | null> {
  if (typeof window === "undefined") return null;
  if (inFlightRefresh) {
    return await inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    try {
      const csrf = await ensureCsrfToken();
      const response = await fetch(buildApiUrl("/api/v1/auth/refresh/"), {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": csrf,
        },
        body: JSON.stringify({}),
      });
      if (!response.ok) {
        setAccessToken(null);
        return null;
      }
      const data = (await response.json()) as { access_token: string; user: UserDto };
      setAccessToken(data.access_token);
      return data;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return await inFlightRefresh;
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean;
  csrf?: boolean;
  signal?: AbortSignal;
};

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, auth = true, csrf = false, signal } = options;
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

  const buildHeaders = async (tokenOverride?: string | null): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {};
    if (!isFormData && body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    const token = tokenOverride !== undefined ? tokenOverride : accessTokenMemory;
    if (auth && token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    if (csrf) {
      headers["X-CSRFToken"] = await ensureCsrfToken();
    }
    return headers;
  };

  const buildInit = async (tokenOverride?: string | null): Promise<RequestInit> => {
    const init: RequestInit = {
      method,
      credentials: "include",
      headers: await buildHeaders(tokenOverride),
    };
    if (body !== undefined) {
      init.body = isFormData ? (body as FormData) : JSON.stringify(body);
    }
    if (signal) {
      init.signal = signal;
    }
    return init;
  };

  let response: Response;
  try {
    response = await fetch(buildApiUrl(path), await buildInit());
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiClientError(
      0,
      "network_error",
      "Could not reach the SRI SADAN backend server. Please check your connection.",
    );
  }

  if (response.status === 401 && auth && typeof window !== "undefined") {
    const refreshed = await refreshSession();
    if (refreshed?.access_token) {
      response = await fetch(buildApiUrl(path), await buildInit(refreshed.access_token));
    } else {
      onUnauthorizedCallback?.();
    }
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export async function apiDownloadBlob(path: string): Promise<Blob> {
  const makeFetch = (token: string | null) =>
    fetch(buildApiUrl(path), {
      method: "GET",
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

  let response = await makeFetch(accessTokenMemory);
  if (response.status === 401 && typeof window !== "undefined") {
    const refreshed = await refreshSession();
    if (refreshed?.access_token) {
      response = await makeFetch(refreshed.access_token);
    }
  }
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return await response.blob();
}

export function formatApiErrorMessage(
  err: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  if (err instanceof ApiClientError) {
    const firstFieldErrors = Object.values(err.errors).flat();
    if (firstFieldErrors.length > 0 && firstFieldErrors[0]) {
      return `${err.message} ${firstFieldErrors[0]}`;
    }
    return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
