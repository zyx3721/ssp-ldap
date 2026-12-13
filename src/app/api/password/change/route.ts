import { z } from "zod";

import { changePassword } from "@/server/services/change-password";
import { readJson } from "@/server/http/body";
import { ok, withApi } from "@/server/http/response";
import { assertSameOrigin } from "@/server/http/origin";
import { getClientIp } from "@/server/http/request-ip";

export const runtime = "nodejs";

const schema = z.object({
  login: z.string().min(1).max(256),
  oldPassword: z.string().min(1).max(1024),
  newPassword: z.string().min(1).max(1024),
  confirmPassword: z.string().min(1).max(1024),
});

export async function POST(request: Request) {
  return withApi(async () => {
    assertSameOrigin(request);
    const body = schema.parse(await readJson(request));
    await changePassword({
      ...body,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? undefined,
    });
    return ok({ message: "密码修改成功" });
  });
}
