import { z } from "zod";

import { requireAdmin } from "@/server/auth/admin-session";
import { testServiceConnection, testUserLookup } from "@/server/ad/client";
import { AdError } from "@/server/ad/errors";
import { getRuntimeConfig, isAdConfigured } from "@/server/config/store";
import { readJson } from "@/server/http/body";
import { ApiError, Errors } from "@/server/http/errors";
import { assertSameOrigin } from "@/server/http/origin";
import { getClientIp } from "@/server/http/request-ip";
import { ok, withApi } from "@/server/http/response";
import { audit } from "@/server/services/audit";

export const runtime = "nodejs";

const schema = z.object({
  login: z.string().max(256).optional(),
});

export async function POST(request: Request) {
  return withApi(async () => {
    await requireAdmin();
    assertSameOrigin(request);

    const body = schema.parse(await readJson(request));
    const { config, secrets } = await getRuntimeConfig();
    if (!isAdConfigured(config, secrets)) {
      await audit({
        action: "admin.ad_test",
        result: "failure",
        ip: getClientIp(request),
        userAgent: request.headers.get("user-agent") ?? undefined,
        detail: { reason: "config_incomplete", login: body.login ?? null },
      });
      throw Errors.badRequest("请先保存并完成 AD 配置");
    }

    const ad = { ...config.ad, bindPassword: secrets.adBindPassword ?? "" };

    try {
      const connection = await testServiceConnection(ad);
      let user = null;
      if (body.login?.trim()) {
        user = await testUserLookup(ad, body.login.trim());
      }

      await audit({
        action: "admin.ad_test",
        result: "success",
        ip: getClientIp(request),
        userAgent: request.headers.get("user-agent") ?? undefined,
        detail: {
          login: body.login ?? null,
          matched: connection.matched,
          userFound: Boolean(user),
        },
      });

      return ok({ matched: connection.matched, user });
    } catch (error) {
      const message = error instanceof AdError ? error.message : "AD 测试失败";
      await audit({
        action: "admin.ad_test",
        result: "failure",
        ip: getClientIp(request),
        userAgent: request.headers.get("user-agent") ?? undefined,
        detail: { message: error instanceof AdError ? error.diagnostic : String(error) },
      });
      throw new ApiError(
        error instanceof AdError && error.kind === "connection" ? 503 : 400,
        "AD_TEST_FAILED",
        message,
      );
    }
  });
}
