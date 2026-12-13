import "server-only";

import { NextResponse } from "next/server";
import { z } from "zod";

import {
  adminCookieOptions,
  ADMIN_COOKIE,
  isSecureRequest,
  signAdminSession,
} from "@/server/auth/admin-session";
import { safeEqualString } from "@/server/auth/crypto";
import { getEnv } from "@/server/config/env";
import { defaultConfig } from "@/server/config/schema";
import { getRuntimeConfig } from "@/server/config/store";
import { readJson } from "@/server/http/body";
import { Errors } from "@/server/http/errors";
import { assertSameOrigin } from "@/server/http/origin";
import { getClientIp } from "@/server/http/request-ip";
import { recordFailure, resetRateLimit, retryAfterSeconds } from "@/server/http/rate-limit";
import { withApi } from "@/server/http/response";
import { audit } from "@/server/services/audit";

export const runtime = "nodejs";

const schema = z.object({
  key: z.string().min(1).max(1024),
});

function windowMs(minutes: number): number {
  return minutes * 60 * 1000;
}

function rateLimitMessage(seconds: number): string {
  return `尝试过于频繁，请于 ${Math.max(1, Math.ceil(seconds / 60))} 分钟后重试`;
}

export async function POST(request: Request) {
  return withApi(async () => {
    assertSameOrigin(request);

    let env;
    try {
      env = getEnv();
    } catch (error) {
      throw Errors.internal(error instanceof Error ? error.message : "管理密钥未配置");
    }

    const body = schema.parse(await readJson(request));
    const ip = getClientIp(request);
    const userAgent = request.headers.get("user-agent") ?? undefined;

    let security = defaultConfig().security;
    try {
      const runtime = await getRuntimeConfig();
      security = runtime.config.security;
    } catch {
      // 配置损坏时仍允许管理员登录并修复配置。
    }

    const limitKey = `admin-login:ip:${ip}`;
    const window = windowMs(security.adminLoginWindowMinutes);
    const retryAfter = retryAfterSeconds(limitKey, security.adminLoginPerIp, window);
    if (retryAfter > 0) {
      await audit({
        action: "admin.login",
        result: "failure",
        ip,
        userAgent,
        detail: { reason: "rate_limited", retryAfterSeconds: retryAfter },
      });
      throw Errors.tooMany(rateLimitMessage(retryAfter), retryAfter);
    }

    if (!safeEqualString(body.key, env.adminKey)) {
      recordFailure(limitKey, window);
      const retryAfterInvalid = retryAfterSeconds(limitKey, security.adminLoginPerIp, window);
      if (retryAfterInvalid > 0) {
        await audit({
          action: "admin.login",
          result: "failure",
          ip,
          userAgent,
          detail: { reason: "rate_limited", retryAfterSeconds: retryAfterInvalid },
        });
        throw Errors.tooMany(rateLimitMessage(retryAfterInvalid), retryAfterInvalid);
      }

      await audit({
        action: "admin.login",
        result: "failure",
        ip,
        userAgent,
        detail: { reason: "invalid_key" },
      });
      throw Errors.unauthorized("访问密钥不正确");
    }

    resetRateLimit(limitKey);
    const token = await signAdminSession();
    const response = NextResponse.json({ ok: true, data: {} });
    response.cookies.set(ADMIN_COOKIE, token, adminCookieOptions(isSecureRequest(request)));

    await audit({ action: "admin.login", result: "success", ip, userAgent });
    return response;
  });
}

export async function DELETE(request: Request) {
  return withApi(async () => {
    assertSameOrigin(request);
    const response = NextResponse.json({ ok: true, data: {} });
    response.cookies.set(ADMIN_COOKIE, "", {
      ...adminCookieOptions(isSecureRequest(request)),
      maxAge: 0,
    });
    await audit({
      action: "admin.logout",
      result: "success",
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? undefined,
    });
    return response;
  });
}
