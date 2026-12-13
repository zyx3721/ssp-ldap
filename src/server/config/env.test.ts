import { afterEach, describe, expect, it } from "vitest";

import { getEnv, resetEnvCache } from "@/server/config/env";

const original = {
  adminKey: process.env.SSP_ADMIN_KEY,
  secretKey: process.env.SSP_SECRET_KEY,
};

function restoreEnv() {
  if (original.adminKey === undefined) delete process.env.SSP_ADMIN_KEY;
  else process.env.SSP_ADMIN_KEY = original.adminKey;
  if (original.secretKey === undefined) delete process.env.SSP_SECRET_KEY;
  else process.env.SSP_SECRET_KEY = original.secretKey;
  resetEnvCache();
}

function setBaseEnv(adminKey = "admin-key", secretKey = "secret-key-123456") {
  process.env.SSP_ADMIN_KEY = adminKey;
  process.env.SSP_SECRET_KEY = secretKey;
  resetEnvCache();
}

afterEach(restoreEnv);

describe("环境变量", () => {
  it("接受合法的管理密钥与会话根密钥", () => {
    setBaseEnv();
    expect(getEnv()).toMatchObject({
      adminKey: "admin-key",
      secretKey: "secret-key-123456",
    });
  });

  it("拒绝缺失或不足 8 位的管理密钥", () => {
    setBaseEnv("short");
    expect(() => getEnv()).toThrow("SSP_ADMIN_KEY");
  });

  it("拒绝缺失或不足 16 位的配置根密钥", () => {
    setBaseEnv("admin-key", "short");
    expect(() => getEnv()).toThrow("SSP_SECRET_KEY");
  });
});
