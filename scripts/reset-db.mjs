#!/usr/bin/env node
/**
 * 重建 SQLite 数据库：删除数据库文件后重新执行 Prisma db push。
 * 会清空全部数据，必须显式传入 --yes。
 *
 * 用法：pnpm db:reset --yes
 */
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";

import { loadEnvFile, resolveDatabaseLocation } from "./lib/env.mjs";

if (!process.argv.includes("--yes")) {
  console.error("该命令会清空数据库全部数据。确认重新初始化请执行：pnpm db:reset --yes");
  process.exit(1);
}

loadEnvFile();

const database = resolveDatabaseLocation();
for (const suffix of ["", "-wal", "-shm", "-journal"]) {
  rmSync(`${database.databaseFile}${suffix}`, { force: true });
}

const result = spawnSync(
  process.execPath,
  [path.join(process.cwd(), "scripts", "with-db.mjs"), "prisma", "db", "push", "--skip-generate"],
  {
    stdio: "inherit",
    env: process.env,
  },
);

if (result.status !== 0) {
  console.error("[db:reset] 数据库重建失败");
}

process.exit(result.status ?? 1);
