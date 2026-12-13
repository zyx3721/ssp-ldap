import { z } from "zod";

import { confirmPasswordReset } from "@/server/services/reset-password";
import { readJson } from "@/server/http/body";
import { ok, withApi } from "@/server/http/response";
import { assertSameOrigin } from "@/server/http/origin";
import { getClientIp } from "@/server/http/request-ip";

export const runtime = "nodejs";

const schema = z.object({
  token: z.string().min(1).max(4096),
  newPassword: z.string().min(1).max(1024),
  confirmPassword: z.string().min(1).max(1024),
});

export async function POST(request: Request) {
  return withApi(async () => {
    assertSameOrigin(request);
    const body = schema.parse(await readJson(request));
    await confirmPasswordReset({
      ...body,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? undefined,
    });
    return ok({ message: "密码重置成功" });
  });
}
