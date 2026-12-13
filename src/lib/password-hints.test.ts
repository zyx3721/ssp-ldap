import { describe, expect, it } from "vitest";

import { policyHints } from "@/lib/password-hints";
import { passwordSchema } from "@/server/config/schema";

describe("policyHints", () => {
  it("最小与最大长度同时配置时合并为一条提示", () => {
    const hints = policyHints(passwordSchema.parse({ minLength: 10, maxLength: 40 }));

    expect(hints).toContain("至少 10 位，最多 40 位");
    expect(hints).not.toContain("至少 10 位");
  });

  it("最小与最大长度相同时提示为固定位数", () => {
    const hints = policyHints(passwordSchema.parse({ minLength: 12, maxLength: 12 }));

    expect(hints).toContain("必须为 12 位");
  });

  it("特殊字符范围与禁止字符会出现在提示中", () => {
    const hints = policyHints(
      passwordSchema.parse({
        minSpecial: 1,
        specialChars: "!!!@#!",
        forbiddenChars: "1122",
      }),
    );

    expect(hints).toContain("至少 1 个特殊字符（!@#）");
    expect(hints).toContain("不能包含禁止字符（12）");
  });

  it("禁止词会显示具体内容", () => {
    const hints = policyHints(passwordSchema.parse({ forbiddenWords: ["dream", "admin"] }));

    expect(hints).toContain("不能包含禁止词（dream，admin）");
  });

  it("只配置一端时保持单条提示", () => {
    expect(policyHints(passwordSchema.parse({ minLength: 10, maxLength: 0 }))).toContain(
      "至少 10 位",
    );
    expect(policyHints(passwordSchema.parse({ minLength: 0, maxLength: 40 }))).toContain(
      "最多 40 位",
    );
  });
});