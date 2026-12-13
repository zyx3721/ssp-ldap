import { afterEach, describe, expect, it, vi } from "vitest";

import {
  SESSION_ACTIVITY_PING_MS,
  SESSION_COOKIE_MAX_AGE_SECONDS,
  SESSION_TTL_HOURS,
  SESSION_TTL_SECONDS,
  parseSessionTtlHours,
} from "@/server/config/session-ttl";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("管理会话超时配置", () => {
  it("未配置时默认 12 小时", () => {
    expect(parseSessionTtlHours(undefined)).toBe(12);
    expect(parseSessionTtlHours("")).toBe(12);
  });

  it("支持小数小时", () => {
    expect(parseSessionTtlHours("1.5")).toBe(1.5);
    expect(parseSessionTtlHours("12.5")).toBe(12.5);
  });

  it("将越界值限制在 0.01-8760 小时", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(parseSessionTtlHours("0")).toBe(12);
    expect(parseSessionTtlHours("-1")).toBe(12);
    expect(parseSessionTtlHours("abc")).toBe(12);
    expect(parseSessionTtlHours("0.001")).toBe(0.01);
    expect(parseSessionTtlHours("999999")).toBe(8760);
  });

  it("派生 token、Cookie 与续期节奏", () => {
    expect(SESSION_TTL_SECONDS).toBe(Math.round(SESSION_TTL_HOURS * 3600));
    expect(SESSION_COOKIE_MAX_AGE_SECONDS).toBeGreaterThanOrEqual(30 * 24 * 60 * 60);
    expect(SESSION_ACTIVITY_PING_MS).toBeGreaterThanOrEqual(1000);
    expect(SESSION_ACTIVITY_PING_MS).toBeLessThanOrEqual(5 * 60 * 1000);
  });
});
