import { z } from "zod";

import { requireAdmin } from "@/server/auth/admin-session";
import { getRuntimeConfig, isSmtpConfigured } from "@/server/config/store";
import { readJson } from "@/server/http/body";
import { ApiError, Errors } from "@/server/http/errors";
import { assertSameOrigin } from "@/server/http/origin";
import { getClientIp } from "@/server/http/request-ip";
import { ok, withApi } from "@/server/http/response";
import { sendTestMail, MailError } from "@/server/mail/transport";
import { audit } from "@/server/services/audit";

export const runtime = "nodejs";

const schema = z.object({
  to: z.string().min(1).max(320),
});

export async function POST(request: Request) {
  return withApi(async () => {
    await requireAdmin();
    assertSameOrigin(request);

    const body = schema.parse(await readJson(request));
    const { config, secrets } = await getRuntimeConfig();
    if (!isSmtpConfigured(config, secrets)) {
      await audit({
        action: "admin.mail_test",
        result: "failure",
        ip: getClientIp(request),
        userAgent: request.headers.get("user-agent") ?? undefined,
        detail: { reason: "config_incomplete", to: body.to },
      });
      throw Errors.badRequest("请先保存并完成邮件配置");
    }

    try {
      await sendTestMail(config.smtp, secrets.smtpPassword ?? "", body.to);
      await audit({
        action: "admin.mail_test",
        result: "success",
        ip: getClientIp(request),
        userAgent: request.headers.get("user-agent") ?? undefined,
        detail: { to: body.to },
      });
      return ok({ message: "测试邮件已发送" });
    } catch (error) {
      const diagnostic = error instanceof MailError ? error.diagnostic : String(error);
      await audit({
        action: "admin.mail_test",
        result: "failure",
        ip: getClientIp(request),
        userAgent: request.headers.get("user-agent") ?? undefined,
        detail: { to: body.to, diagnostic },
      });
      throw new ApiError(400, "MAIL_TEST_FAILED", diagnostic);
    }
  });
}
