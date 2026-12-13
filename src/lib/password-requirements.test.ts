import { describe, expect, it } from "vitest";

import { passwordSchema } from "@/server/config/schema";
import {
  evaluatePasswordRequirements,
  strengthBarColor,
  strengthLabel,
} from "@/lib/password-requirements";

const policy = passwordSchema.parse({});

function statusOf(
  password: string,
  id: string,
  options: { login?: string; oldPassword?: string; strengthScore?: number } = {},
) {
  const requirements = evaluatePasswordRequirements({
    password,
    login: options.login ?? "alice",
    oldPassword: options.oldPassword ?? "",
    policy,
    strengthScore: options.strengthScore,
  });
  return requirements.find((item) => item.id === id)?.status;
}

describe("password requirements", () => {
  it("空密码时规则处于待输入状态", () => {
    expect(statusOf("", "minLength")).toBe("pending");
    expect(statusOf("", "minUpper")).toBe("pending");
  });

  it("根据输入动态判断长度与字符类别", () => {
    expect(statusOf("Abcdef12", "minLength")).toBe("pass");
    expect(statusOf("Abcdef12", "minLower")).toBe("pass");
    expect(statusOf("Abcdef12", "minUpper")).toBe("pass");
    expect(statusOf("Abcdef12", "minDigit")).toBe("pass");
    expect(statusOf("abc", "minLength")).toBe("fail");
    expect(statusOf("abc", "minUpper")).toBe("fail");
    expect(statusOf("abc", "minDigit")).toBe("fail");
  });

  it("最小与最大长度同时配置时合并为一条规则", () => {
    const policy = passwordSchema.parse({ minLength: 10, maxLength: 40 });
    const evaluate = (password: string) =>
      evaluatePasswordRequirements({
        password,
        login: "alice",
        oldPassword: "",
        policy,
      }).find((item) => item.id === "length");

    expect(evaluate("Abcdefgh12")?.label).toBe("至少 10 位，最多 40 位");
    expect(evaluate("Abcdefgh12")?.status).toBe("pass");
    expect(evaluate("Abc")?.status).toBe("fail");
    expect(evaluate("A".repeat(41))?.status).toBe("fail");
  });

  it("最小与最大长度相同时提示为固定位数", () => {
    const policy = passwordSchema.parse({ minLength: 12, maxLength: 12 });
    const evaluate = (password: string) =>
      evaluatePasswordRequirements({
        password,
        login: "alice",
        oldPassword: "",
        policy,
      }).find((item) => item.id === "length");

    expect(evaluate("Abcdefgh1234")?.label).toBe("必须为 12 位");
    expect(evaluate("Abcdefgh1234")?.status).toBe("pass");
    expect(evaluate("Abcdefgh123")?.status).toBe("fail");
    expect(evaluate("Abcdefgh12345")?.status).toBe("fail");
  });

  it("特殊字符与禁止字符规则包含配置内容", () => {
    const policy = passwordSchema.parse({
      minSpecial: 1,
      specialChars: "!@#",
      forbiddenChars: "12",
    });
    const requirements = evaluatePasswordRequirements({
      password: "Abcdefg1",
      login: "alice",
      oldPassword: "",
      policy,
    });

    expect(requirements.find((item) => item.id === "minSpecial")?.label).toBe(
      "至少 1 个特殊字符（!@#）",
    );
    expect(requirements.find((item) => item.id === "forbiddenChars")?.label).toBe(
      "不能包含禁止字符（12）",
    );
  });

  it("禁止词规则包含具体内容", () => {
    const policy = passwordSchema.parse({ forbiddenWords: ["dream", "admin"] });
    const requirements = evaluatePasswordRequirements({
      password: "Abcdefg1",
      login: "alice",
      oldPassword: "",
      policy,
    });

    expect(requirements.find((item) => item.id === "forbiddenWords")?.label).toBe(
      "不能包含禁止词（dream，admin）",
    );
  });

  it("校验登录名与旧密码限制", () => {
    expect(statusOf("Abcdef12", "diffLogin", { login: "Abcdef12" })).toBe("fail");
    expect(statusOf("Abcdef12", "diffLogin", { login: "alice" })).toBe("pass");
    expect(statusOf("Abcdef12", "noReuse", { oldPassword: "Abcdef12" })).toBe("fail");
    expect(statusOf("Abcdef12", "noReuse", { oldPassword: "OldPass1" })).toBe("pass");
    expect(statusOf("Abcdef12", "noReuse", { oldPassword: "" })).toBe("pending");
  });

  it("重置密码可排除旧密码规则", () => {
    const requirements = evaluatePasswordRequirements({
      password: "Abcdef12",
      login: "alice",
      oldPassword: "",
      policy,
      includeNoReuse: false,
    });
    expect(requirements.some((item) => item.id === "noReuse")).toBe(false);
  });

  it("按强度阈值判断 entropy 规则", () => {
    const entropyPolicy = passwordSchema.parse({ entropyCheck: true, minEntropy: 3 });
    const requirements = evaluatePasswordRequirements({
      password: "Abcdef12",
      login: "alice",
      oldPassword: "",
      policy: entropyPolicy,
      strengthScore: 2,
    });
    expect(requirements.find((item) => item.id === "entropy")?.status).toBe("fail");

    const passed = evaluatePasswordRequirements({
      password: "Abcdef12",
      login: "alice",
      oldPassword: "",
      policy: entropyPolicy,
      strengthScore: 3,
    });
    expect(passed.find((item) => item.id === "entropy")?.status).toBe("pass");
  });

  it("提供强度文案与颜色", () => {
    expect(strengthLabel(0)).toBe("很弱");
    expect(strengthLabel(4)).toBe("很强");
    expect(strengthLabel(null)).toBe("尚未输入");
    expect(strengthBarColor(0)).toContain("red");
    expect(strengthBarColor(4)).toContain("emerald");
  });
});
