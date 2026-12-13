import { describe, expect, it } from "vitest";

import { allMails, buildUserFilter, firstMail } from "@/server/ad/user";
import { adSchema } from "@/server/config/schema";

const config = adSchema.parse({
  userFilter: "(&(objectClass=user)(sAMAccountName={login}))",
});

describe("AD user helpers", () => {
  it("转义登录名中的过滤器特殊字符", () => {
    const filter = buildUserFilter(config, "*)(uid=*");
    expect(filter).toContain("\\2a");
    expect(filter).not.toContain("*)(uid=*");
  });

  it("过滤器缺少占位符时拒绝", () => {
    const invalid = adSchema.parse({ userFilter: "(objectClass=user)" });
    expect(() => buildUserFilter(invalid, "alice")).toThrow();
  });

  it("优先返回 mail 属性", () => {
    expect(
      firstMail(config, {
        mail: ["alice@example.com"],
        proxyAddresses: ["SMTP:alias@example.com"],
      }),
    ).toBe("alice@example.com");
  });

  it("收集所有可用邮箱", () => {
    expect(
      allMails(config, {
        mail: ["alice@example.com"],
        proxyAddresses: ["SMTP:alias@example.com"],
      }),
    ).toEqual(["alice@example.com", "alias@example.com"]);
  });

  it("proxyAddresses 去除 smtp 前缀", () => {
    expect(
      firstMail(config, {
        proxyAddresses: ["SMTP:alias@example.com"],
      }),
    ).toBe("alias@example.com");
  });
});
