import "server-only";

import { Errors } from "@/server/http/errors";

/**
 * 管理接口与公开表单的轻量 CSRF/跨站防护：
 * - 有 Origin 时，必须与当前站点一致；
 * - 无 Origin 时，若浏览器声明 Sec-Fetch-Site，则只允许 same-origin / none。
 */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const url = new URL(request.url);

  if (!origin) {
    const fetchSite = request.headers.get("sec-fetch-site");
    if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
      throw Errors.forbidden("请求来源不合法");
    }
    return;
  }

  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const expected = `${proto}://${host}`;

  if (origin !== expected) {
    throw Errors.forbidden("请求来源不合法");
  }
}
