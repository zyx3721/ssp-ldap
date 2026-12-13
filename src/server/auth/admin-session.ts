import "server-only";

import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

import { deriveKey, sha256Hex } from "@/server/auth/crypto";
import { getEnv } from "@/server/config/env";
import { SESSION_COOKIE_MAX_AGE_SECONDS, SESSION_TTL_SECONDS } from "@/server/config/session-ttl";
import { Errors } from "@/server/http/errors";

export const ADMIN_COOKIE = "ssp_admin_session";

function adminKeyFingerprint(): string {
  return sha256Hex(getEnv().adminKey).slice(0, 16);
}

function jwtKey(): Uint8Array {
  return new Uint8Array(deriveKey("ssp-ldap/admin-jwt"));
}

export async function signAdminSession(): Promise<string> {
  return new SignJWT({ scope: "admin", kv: adminKeyFingerprint() })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("admin")
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(jwtKey());
}

export async function verifyAdminSessionToken(token: string): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, jwtKey());
    if (payload.scope !== "admin" || payload.kv !== adminKeyFingerprint()) return false;
    if (typeof payload.iat !== "number") return false;
    // 旧 token 的 exp 可能仍按更长的有效期签发，统一按 iat 执行当前空闲超时策略。
    if (Math.floor(Date.now() / 1000) - payload.iat > SESSION_TTL_SECONDS) return false;
    return true;
  } catch {
    return false;
  }
}

export async function getAdminSession(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE)?.value;
  if (!token) return false;
  return verifyAdminSessionToken(token);
}

export async function renewAdminSessionCookie(secure = false): Promise<boolean> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE)?.value;
  if (!token) return false;
  if (!(await verifyAdminSessionToken(token))) return false;

  store.set(ADMIN_COOKIE, await signAdminSession(), adminCookieOptions(secure));
  return true;
}

export async function hasAdminSessionCookie(): Promise<boolean> {
  const store = await cookies();
  return Boolean(store.get(ADMIN_COOKIE)?.value);
}

/** 反向代理可能追加多个协议值，只取最外层协议判断是否 HTTPS。 */
export function isSecureRequest(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  const protocol = forwarded || new URL(request.url).protocol.replace(":", "").toLowerCase();
  return protocol === "https";
}

export async function requireAdmin(): Promise<void> {
  if (!(await getAdminSession())) {
    throw Errors.unauthorized("请先登录管理后台");
  }
}

export function adminCookieOptions(secure = false) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
    secure,
  };
}
