import { adminHref, getClientAdminContextPath } from "@/lib/admin-path";

export class ApiClientError extends Error {
  readonly code: string;
  readonly reason?: string;
  readonly status: number;
  readonly issues?: Array<{ path: string; message: string }>;
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    options: {
      code: string;
      status: number;
      reason?: string;
      issues?: Array<{ path: string; message: string }>;
      retryAfterSeconds?: number;
    },
  ) {
    super(message);
    this.name = "ApiClientError";
    this.code = options.code;
    this.status = options.status;
    this.reason = options.reason;
    this.issues = options.issues;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

type ApiResponse<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: string;
        message: string;
        reason?: string;
        issues?: Array<{ path: string; message: string }>;
        retryAfterSeconds?: number;
      };
    };

function redirectToAdminLogin(): void {
  if (typeof window === "undefined") return;
  const loginPath = adminHref(getClientAdminContextPath(), "/login");
  if (window.location.pathname === loginPath) return;
  window.location.replace(`${loginPath}?reason=expired`);
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  let body: ApiResponse<T> | null = null;
  try {
    body = (await response.json()) as ApiResponse<T>;
  } catch {
    body = null;
  }

  if (!response.ok || !body || body.ok === false) {
    const error = body && body.ok === false ? body.error : null;
    const method = (init?.method ?? "GET").toUpperCase();
    const isLoginRequest = url === "/api/admin/session" && method === "POST";

    if (response.status === 401 && url.startsWith("/api/admin/") && !isLoginRequest) {
      redirectToAdminLogin();
    }

    throw new ApiClientError(error?.message ?? "请求失败，请稍后再试", {
      code: error?.code ?? "REQUEST_FAILED",
      status: response.status,
      reason: error?.reason,
      issues: error?.issues,
      retryAfterSeconds: error?.retryAfterSeconds,
    });
  }

  return body.data;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.issues?.length) {
      return error.issues[0].message;
    }
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return "操作失败，请稍后再试";
}
