import { describe, expect, it } from "vitest";

import { formatDate, formatIp, normalizeIpAddress } from "@/lib/format";

describe("format helpers", () => {
  it("归一化回环与 IPv4-mapped IPv6", () => {
    expect(normalizeIpAddress("::1")).toBe("127.0.0.1");
    expect(normalizeIpAddress("::ffff:127.0.0.1")).toBe("127.0.0.1");
    expect(normalizeIpAddress("[::1]")).toBe("127.0.0.1");
    expect(normalizeIpAddress("fe80::1%eth0")).toBe("fe80::1");
  });

  it("展示 IP 时优先选择 IPv4", () => {
    expect(formatIp("2001:db8::1, 10.0.0.1")).toBe("10.0.0.1");
    expect(formatIp("2001:db8::1")).toBe("2001:db8::1");
    expect(formatIp("unknown")).toBe("-");
    expect(formatIp(null)).toBe("-");
  });

  it("格式化时间并在非法输入时返回占位符", () => {
    expect(formatDate(new Date(2026, 11, 11, 9, 5))).toBe("2026/12/11 09:05:00");
    expect(formatDate("not-a-date")).toBe("-");
    expect(formatDate(null)).toBe("-");
  });
});
