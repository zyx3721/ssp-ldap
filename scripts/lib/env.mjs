import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** 读取 .env（不覆盖已存在的进程环境变量），支持 KEY=VALUE 与引号包裹。 */
export function loadEnvFile(file = path.resolve(process.cwd(), ".env")) {
  if (!existsSync(file)) return;

  const content = readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const index = line.indexOf("=");
    if (index === -1) continue;

    const key = line.slice(0, index).trim();
    if (!key) continue;

    let value = line.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, "").trim();
    }

    if (process.env[key] === undefined) process.env[key] = value;
  }
}

/** 解析 SQLite 位置：只认 SSP_DB_PATH，未设置时使用 ./data/ssp.db。 */
export function resolveDatabaseLocation(env = process.env, cwd = process.cwd()) {
  const configured = env.SSP_DB_PATH?.trim();
  const databaseFile = configured
    ? path.resolve(cwd, configured)
    : path.join(cwd, "data", "ssp.db");

  return {
    dataDir: path.dirname(databaseFile),
    databaseFile,
    databaseUrl: `file:${databaseFile.replace(/\\/g, "/")}`,
  };
}
