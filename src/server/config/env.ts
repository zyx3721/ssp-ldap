import "server-only";

import { resolveDatabaseLocation } from "@/server/config/database-path";

export type AppEnv = {
  adminKey: string;
  secretKey: string;
  dataDir: string;
};

let cached: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cached) return cached;

  const adminKey = process.env.SSP_ADMIN_KEY?.trim() ?? "";
  const secretKey = process.env.SSP_SECRET_KEY?.trim() ?? "";

  if (adminKey.length < 8) {
    throw new Error("SSP_ADMIN_KEY 未配置或长度不足 8 位");
  }
  if (secretKey.length < 16) {
    throw new Error("SSP_SECRET_KEY 未配置或长度不足 16 位");
  }

  cached = {
    adminKey,
    secretKey,
    dataDir: resolveDatabaseLocation().dataDir,
  };

  return cached;
}

/** 仅用于测试：清空环境变量缓存。 */
export function resetEnvCache(): void {
  cached = null;
}
