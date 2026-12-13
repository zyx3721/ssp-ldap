import "server-only";

import { normalizeIpAddress } from "@/lib/format";

/**
 * Next.js Route Handler 不直接暴露 socket 地址。
 * Nginx 用 $remote_addr 覆盖写入 X-Real-IP，并用 $proxy_add_x_forwarded_for
 * 把真实对端追加到 X-Forwarded-For 末尾；直连时 Next.js 会把 socket 地址
 * 填入缺失的 X-Forwarded-For。因此取最后一跳即可兼容两种部署，客户端伪造
 * 的前置段不会影响限流与审计。
 */
export function getClientIp(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return normalizeIpAddress(realIp);

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((hop) => hop.trim())
      .filter(Boolean);
    const last = hops[hops.length - 1];
    if (last) return normalizeIpAddress(last);
  }

  return "unknown";
}
