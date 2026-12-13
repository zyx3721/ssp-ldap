import { describe, expect, it } from "vitest";

import { getClientIp } from "@/server/http/request-ip";

function requestWith(headers: Record<string, string>): Request {
  return new Request("http://localhost/api/test", { headers });
}

describe("getClientIp", () => {
  it("优先使用反向代理覆盖写入的 X-Real-IP", () => {
    const request = requestWith({
      "x-real-ip": "10.0.0.8",
      "x-forwarded-for": "1.2.3.4, 203.0.113.9",
    });

    expect(getClientIp(request)).toBe("10.0.0.8");
  });

  it("无 X-Real-IP 时取 X-Forwarded-For 最后一跳", () => {
    const request = requestWith({ "x-forwarded-for": "1.2.3.4, 10.0.0.8" });

    expect(getClientIp(request)).toBe("10.0.0.8");
  });

  it("归一化 IPv4-mapped IPv6 与回环地址", () => {
    expect(getClientIp(requestWith({ "x-forwarded-for": "::ffff:10.0.0.8" }))).toBe("10.0.0.8");
    expect(getClientIp(requestWith({ "x-forwarded-for": "::1" }))).toBe("127.0.0.1");
  });

  it("没有可用地址时返回 unknown", () => {
    expect(getClientIp(requestWith({}))).toBe("unknown");
    expect(getClientIp(requestWith({ "x-forwarded-for": " , " }))).toBe("unknown");
  });
});
