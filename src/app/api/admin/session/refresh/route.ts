import "server-only";

import { isSecureRequest, renewAdminSessionCookie } from "@/server/auth/admin-session";
import { Errors } from "@/server/http/errors";
import { assertSameOrigin } from "@/server/http/origin";
import { ok, withApi } from "@/server/http/response";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return withApi(async () => {
    assertSameOrigin(request);

    const renewed = await renewAdminSessionCookie(isSecureRequest(request));
    if (!renewed) throw Errors.unauthorized("请先登录管理后台");

    return ok({ renewed: true });
  });
}
