import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";

import { deriveKey, sha256Hex } from "@/server/auth/crypto";
import {
  isSecureRequest,
  signAdminSession,
  verifyAdminSessionToken,
} from "@/server/auth/admin-session";
import { getEnv } from "@/server/config/env";
import { SESSION_TTL_SECONDS } from "@/server/config/session-ttl";

function jwtKey(): Uint8Array {
  return new Uint8Array(deriveKey("ssp-ldap/admin-jwt"));
}

function adminKeyFingerprint(): string {
  return sha256Hex(getEnv().adminKey).slice(0, 16);
}

describe("管理会话 token", () => {
  it("接受新签发且密钥指纹匹配的 token", async () => {
    const token = await signAdminSession();
    await expect(verifyAdminSessionToken(token)).resolves.toBe(true);
  });

  it("拒绝超过当前空闲超时但 exp 尚未到期的旧 token", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({
      scope: "admin",
      kv: adminKeyFingerprint(),
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("admin")
      .setIssuedAt(now - SESSION_TTL_SECONDS - 5)
      .setExpirationTime(now + 24 * 60 * 60)
      .sign(jwtKey());

    await expect(verifyAdminSessionToken(token)).resolves.toBe(false);
  });

  it("拒绝作用域或密钥指纹不匹配的 token", async () => {
    const wrongScope = await new SignJWT({
      scope: "user",
      kv: adminKeyFingerprint(),
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("admin")
      .setIssuedAt()
      .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
      .sign(jwtKey());

    const wrongKey = await new SignJWT({
      scope: "admin",
      kv: "0000000000000000",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("admin")
      .setIssuedAt()
      .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
      .sign(jwtKey());

    await expect(verifyAdminSessionToken(wrongScope)).resolves.toBe(false);
    await expect(verifyAdminSessionToken(wrongKey)).resolves.toBe(false);
  });
});

describe("Cookie Secure 判断", () => {
  it("开发环境直连 HTTP 不设置 Secure", () => {
    expect(isSecureRequest(new Request("http://127.0.0.1:3000/admin/login"))).toBe(false);
  });

  it("直连 HTTPS 或 Nginx 传入 https 时设置 Secure", () => {
    expect(isSecureRequest(new Request("https://example.com/admin/login"))).toBe(true);
    expect(
      isSecureRequest(
        new Request("http://127.0.0.1:3000/admin/login", {
          headers: { "x-forwarded-proto": "https" },
        }),
      ),
    ).toBe(true);
  });

  it("只取 X-Forwarded-Proto 最外层协议", () => {
    expect(
      isSecureRequest(
        new Request("http://127.0.0.1:3000/admin/login", {
          headers: { "x-forwarded-proto": "https, http" },
        }),
      ),
    ).toBe(true);
    expect(
      isSecureRequest(
        new Request("http://127.0.0.1:3000/admin/login", {
          headers: { "x-forwarded-proto": "http" },
        }),
      ),
    ).toBe(false);
  });
});
