import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/server/db/client";
import {
  getAdminConfigView,
  getRuntimeConfig,
  resetConfigCache,
  saveSection,
} from "@/server/config/store";

beforeEach(async () => {
  await Promise.all([
    prisma.adConfig.deleteMany(),
    prisma.smtpConfig.deleteMany(),
    prisma.passwordConfig.deleteMany(),
    prisma.resetConfig.deleteMany(),
    prisma.securityConfig.deleteMany(),
    prisma.brandingConfig.deleteMany(),
  ]);
  resetConfigCache();
});

describe("config store", () => {
  it("保存 AD 配置并加密敏感字段", async () => {
    const result = await saveSection(
      "ad",
      {
        url: "ldaps://dc.example.com:636",
        baseDN: "DC=example,DC=com",
        bindDN: "CN=svc-ssp,DC=example,DC=com",
        userFilter: "(&(objectClass=user)(sAMAccountName={login}))",
        bindPassword: "super-secret",
      },
      1,
    );

    expect(result.version).toBe(2);

    const runtime = await getRuntimeConfig();
    expect(runtime.config.ad.baseDN).toBe("DC=example,DC=com");
    expect(runtime.secrets.adBindPassword).toBe("super-secret");
    expect(runtime.versions.ad).toBe(2);
    expect(runtime.versions.smtp).toBe(1);

    const row = await prisma.adConfig.findUnique({ where: { id: 1 } });
    expect(row?.secret).toBeTruthy();
    expect(row?.secret).not.toContain("super-secret");

    const view = await getAdminConfigView();
    expect(view.versions.ad).toBe(2);
    expect(view.secretStatus.adBindPassword).toBe(true);
  });

  it("各配置分区版本相互独立", async () => {
    await saveSection(
      "ad",
      { url: "ldaps://dc.example.com:636", baseDN: "DC=example,DC=com" },
      1,
    );
    await saveSection("smtp", { host: "smtp.example.com" }, 1);

    const view = await getAdminConfigView();
    expect(view.versions.ad).toBe(2);
    expect(view.versions.smtp).toBe(2);
    expect(view.versions.password).toBe(1);
    expect(view.versions.security).toBe(1);
  });

  it("版本不一致时拒绝保存", async () => {
    await expect(
      saveSection(
        "ad",
        { url: "ldaps://dc.example.com:636", baseDN: "DC=example,DC=com" },
        99,
      ),
    ).rejects.toMatchObject({
      status: 409,
    });
  });

  it("空密码表示保持原值，null 表示清除", async () => {
    await saveSection("ad", { url: "ldaps://dc.example.com:636", bindPassword: "secret" }, 1);
    await saveSection("ad", { bindPassword: "" }, 2);
    let runtime = await getRuntimeConfig();
    expect(runtime.secrets.adBindPassword).toBe("secret");

    await saveSection("ad", { bindPassword: null }, 3);
    runtime = await getRuntimeConfig();
    expect(runtime.secrets.adBindPassword).toBeUndefined();
  });
});
