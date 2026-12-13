import { describe, expect, it } from "vitest";

import {
  consume,
  isLimited,
  recordFailure,
  resetRateLimit,
  retryAfterSeconds,
} from "@/server/http/rate-limit";

describe("in-memory rate limit", () => {
  it("达到上限后拒绝", () => {
    const key = `test:${Math.random()}`;
    expect(consume(key, 2, 60_000).allowed).toBe(true);
    expect(consume(key, 2, 60_000).allowed).toBe(true);
    expect(consume(key, 2, 60_000).allowed).toBe(false);
    resetRateLimit(key);
  });

  it("管理员登录失败计数与检查", () => {
    const key = `admin:${Math.random()}`;
    expect(isLimited(key, 2, 60_000)).toBe(false);
    recordFailure(key, 60_000);
    expect(isLimited(key, 2, 60_000)).toBe(false);
    recordFailure(key, 60_000);
    expect(isLimited(key, 2, 60_000)).toBe(true);
    expect(retryAfterSeconds(key, 2, 60_000)).toBeGreaterThan(0);
    resetRateLimit(key);
    expect(retryAfterSeconds(key, 2, 60_000)).toBe(0);
  });
});
