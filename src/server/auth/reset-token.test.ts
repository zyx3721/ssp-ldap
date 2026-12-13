import { describe, expect, it } from "vitest";

import { createResetToken, parseResetToken } from "@/server/auth/reset-token";

describe("reset token", () => {
  it("创建后可解析，保留 pwdLastSet", () => {
    const token = createResetToken({
      login: "alice",
      pwdLastSet: "133456789012345678",
      ttlMinutes: 30,
    });
    const payload = parseResetToken(token);
    expect(payload?.login).toBe("alice");
    expect(payload?.pwdLastSet).toBe("133456789012345678");
  });

  it("拒绝过期令牌", () => {
    const token = createResetToken({
      login: "alice",
      pwdLastSet: "1",
      ttlMinutes: -1,
    });
    expect(parseResetToken(token)).toBeNull();
  });

  it("拒绝被篡改的令牌", () => {
    const token = createResetToken({
      login: "alice",
      pwdLastSet: "1",
      ttlMinutes: 30,
    });
    expect(parseResetToken(`${token}x`)).toBeNull();
  });
});
