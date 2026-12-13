import "server-only";

// 管理后台会话空闲超时：token 有效期、Cookie 保留期与客户端续期节奏统一由此派生。
export function parseSessionTtlHours(
  raw: string | undefined = process.env.SESSION_TTL_HOURS,
  fallback = 12,
): number {
  const value = raw?.trim();
  if (!value) return fallback;

  const hours = Number(value);
  if (!Number.isFinite(hours) || hours <= 0) {
    console.warn(`[config] SESSION_TTL_HOURS 不是有效正数，使用默认值 ${fallback}`);
    return fallback;
  }

  const clamped = Math.min(8760, Math.max(0.01, hours));
  if (clamped < 1) {
    console.warn(`[config] SESSION_TTL_HOURS=${clamped} 小于 1 小时，仅建议用于测试`);
  }
  return clamped;
}

export const SESSION_TTL_HOURS = parseSessionTtlHours();
export const SESSION_TTL_SECONDS = Math.round(SESSION_TTL_HOURS * 3600);

// Cookie 仅用于携带 token，保留期长于 token 有效期，便于过期后识别“曾经登录过”并提示重新登录。
export const SESSION_COOKIE_MAX_AGE_SECONDS = Math.max(SESSION_TTL_SECONDS, 30 * 24 * 60 * 60);

export const SESSION_ACTIVITY_PING_MS = Math.max(
  1000,
  Math.min(5 * 60 * 1000, Math.floor((SESSION_TTL_SECONDS * 1000) / 4)),
);
