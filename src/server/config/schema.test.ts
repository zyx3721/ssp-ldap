import { describe, expect, it } from "vitest";

import {
  adSchema,
  adUrlSchema,
  brandingSchema,
  configSchema,
  defaultConfig,
  securitySchema,
  smtpSaveSchema,
} from "@/server/config/schema";

describe("config schema", () => {
  it("提供完整默认值", () => {
    const config = defaultConfig();
    expect(config.ad.url).toBe("");
    expect(config.ad.userFilter).toBe("");
    expect(config.ad.allowLegacyTLS).toBe(false);
    expect(config.ad.whoChangePassword).toBe("manager");
    expect(config.ad.adForceUnlock).toBe(true);
    expect(config.ad.allowExpiredPassword).toBe(true);
    expect(config.password.minLength).toBe(8);
    expect(config.reset.tokenTtlMinutes).toBe(30);
    expect(config.branding.appName).toBe("SSP LDAP 自助密码服务");
  });

  it("拒绝非 LDAP 协议地址", () => {
    expect(() => adSchema.parse({ url: "https://dc.example.com" })).toThrow();
  });

  it("AD 地址必填且只支持 LDAP 协议", () => {
    expect(() => adUrlSchema.parse("")).toThrow("LDAP 地址不能为空");
    expect(() => adUrlSchema.parse("https://dc.example.com")).toThrow(
      "LDAP 地址必须以 ldap:// 或 ldaps:// 开头",
    );
  });

  it("允许只覆盖部分 AD 字段并保留其他默认值", () => {
    const config = configSchema.parse({
      ad: { url: "ldap://dc.example.com:389" },
    });
    expect(config.ad.url).toBe("ldap://dc.example.com:389");
    expect(config.ad.timeoutSeconds).toBe(8);
    expect(config.smtp.port).toBe(465);
  });

  it("限流与审计参数使用实际范围", () => {
    expect(() => securitySchema.parse({ changePerIp: 101 })).toThrow();
    expect(() => securitySchema.parse({ changeWindowMinutes: 61 })).toThrow();
    expect(() => securitySchema.parse({ adminLoginPerIp: 51 })).toThrow();
    expect(() => securitySchema.parse({ auditRetentionDays: 366 })).toThrow();
    expect(() => securitySchema.parse({ changePerIp: 100 })).not.toThrow();
  });

  it("站点名称不能为空", () => {
    expect(() => brandingSchema.parse({ appName: "" })).toThrow("站点名称不能为空");
    expect(() => brandingSchema.parse({ appName: "   " })).toThrow("站点名称不能为空");
  });

  it("保存 SMTP 配置时要求重置邮件正文包含 {url}", () => {
    const smtp = defaultConfig().smtp;
    expect(() => smtpSaveSchema.parse({ ...smtp, resetBody: "请点击链接重置密码" })).toThrow();
    expect(() =>
      smtpSaveSchema.parse({ ...smtp, resetBody: "请点击 {url} 重置密码" }),
    ).not.toThrow();
  });
});
