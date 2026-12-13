import { z } from "zod";

import { requestPasswordReset } from "@/server/services/reset-password";
import { readJson } from "@/server/http/body";
import { ok, withApi } from "@/server/http/response";
import { assertSameOrigin } from "@/server/http/origin";
import { getClientIp } from "@/server/http/request-ip";

export const runtime = "nodejs";

const schema = z.object({
  login: z.string().min(1).max(256),
  email: z.string().max(320).optional(),
});

export async function POST(request: Request) {
  return withApi(async () => {
    assertSameOrigin(request);
    const body = schema.parse(await readJson(request));
    const result = await requestPasswordReset({
      login: body.login,
      email: body.email,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? undefined,
      origin: new URL(request.url).origin,
    });
    return ok(result);
  });
}
