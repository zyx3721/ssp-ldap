import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";

import { loadEnvFile, resolveDatabaseLocation } from "./lib/env.mjs";

loadEnvFile();

const database = resolveDatabaseLocation();
mkdirSync(database.dataDir, { recursive: true, mode: 0o700 });
process.env.DATABASE_URL = database.databaseUrl;

const [command, ...args] = process.argv.slice(2);
if (!command) {
  console.error("用法: node scripts/with-db.mjs <command> [...args]");
  process.exit(1);
}

const result = spawnSync("pnpm", ["exec", command, ...args], {
  stdio: "inherit",
  env: process.env,
  shell: process.platform === "win32",
});

process.exit(result.status ?? 1);
