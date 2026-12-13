import "server-only";

import { defaultConfig, type Config } from "@/server/config/schema";
import { getConfig } from "@/server/config/store";

/** 公开页面只读取非敏感配置；配置损坏时退回默认值，避免整页 500。 */
export async function loadPublicConfig(): Promise<Config> {
  try {
    return await getConfig();
  } catch (error) {
    console.error("[public-config] 读取配置失败，使用默认值", error);
    return defaultConfig();
  }
}
