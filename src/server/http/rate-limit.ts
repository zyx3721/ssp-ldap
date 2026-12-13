import "server-only";

type Bucket = {
  windowStart: number;
  count: number;
};

const buckets = new Map<string, Bucket>();
let lastCleanup = 0;
const MAX_BUCKETS = 10000;

function cleanup(now: number): void {
  if (now - lastCleanup < 60_000) return;
  lastCleanup = now;
  for (const [key, bucket] of buckets) {
    if (now - bucket.windowStart > 60 * 60 * 1000) {
      buckets.delete(key);
    }
  }
  if (buckets.size > MAX_BUCKETS) {
    const overflow = buckets.size - MAX_BUCKETS;
    let removed = 0;
    for (const key of buckets.keys()) {
      buckets.delete(key);
      if (++removed >= overflow) break;
    }
  }
}

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

/** 每次调用都计数；用于公开的改密/重置申请。 */
export function consume(key: string, max: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  cleanup(now);
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const existing = buckets.get(key);

  if (!existing || existing.windowStart !== windowStart) {
    buckets.set(key, { windowStart, count: 1 });
    return {
      allowed: max >= 1,
      remaining: Math.max(0, max - 1),
      retryAfterSeconds: Math.ceil((windowStart + windowMs - now) / 1000),
    };
  }

  existing.count += 1;
  return {
    allowed: existing.count <= max,
    remaining: Math.max(0, max - existing.count),
    retryAfterSeconds: Math.ceil((windowStart + windowMs - now) / 1000),
  };
}

/** 只检查不计数；用于管理员登录：成功不消耗额度，失败再 record。 */
export function isLimited(key: string, max: number, windowMs: number): boolean {
  return retryAfterSeconds(key, max, windowMs) > 0;
}

/** 返回距离当前固定窗口结束的秒数；未达到上限时返回 0。 */
export function retryAfterSeconds(key: string, max: number, windowMs: number): number {
  const now = Date.now();
  cleanup(now);
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const existing = buckets.get(key);
  if (!existing || existing.windowStart !== windowStart || existing.count < max) return 0;
  return Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));
}

export function recordFailure(key: string, windowMs: number): void {
  const now = Date.now();
  cleanup(now);
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const existing = buckets.get(key);
  if (!existing || existing.windowStart !== windowStart) {
    buckets.set(key, { windowStart, count: 1 });
    return;
  }
  existing.count += 1;
}

export function resetRateLimit(key: string): void {
  buckets.delete(key);
}
