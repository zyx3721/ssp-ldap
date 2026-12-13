import { describe, expect, it } from "vitest";

import { validatePassword } from "@/server/password/policy";
import { passwordSchema } from "@/server/config/schema";

const policy = passwordSchema.parse({});

describe("validatePassword", () => {
  it("接受符合默认规则的密码", () => {
    expect(
      validatePassword({
        password: "Abcdef12",
        confirmPassword: "Abcdef12",
        login: "alice",
        policy,
      }),
    ).toEqual({ ok: true });
  });

  it("拒绝长度不足", () => {
    const result = validatePassword({
      password: "Abc1",
      confirmPassword: "Abc1",
      login: "alice",
      policy,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("tooshort");
  });

  it("拒绝缺少大写字母", () => {
    const result = validatePassword({
      password: "abcdef12",
      confirmPassword: "abcdef12",
      login: "alice",
      policy,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("minupper");
  });

  it("拒绝两次输入不一致", () => {
    const result = validatePassword({
      password: "Abcdef12",
      confirmPassword: "Abcdef13",
      login: "alice",
      policy,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("nomatch");
  });

  it("拒绝与旧密码相同", () => {
    const result = validatePassword({
      password: "Abcdef12",
      confirmPassword: "Abcdef12",
      login: "alice",
      oldPassword: "Abcdef12",
      policy,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("sameasold");
  });

  it("拒绝与登录名相同", () => {
    const result = validatePassword({
      password: "Abcdef12",
      confirmPassword: "Abcdef12",
      login: "Abcdef12",
      policy,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("sameaslogin");
  });

  it("拒绝包含禁止词", () => {
    const custom = passwordSchema.parse({ forbiddenWords: ["company"] });
    const result = validatePassword({
      password: "Company12A",
      confirmPassword: "Company12A",
      login: "alice",
      policy: custom,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("forbiddenwords");
  });
});
