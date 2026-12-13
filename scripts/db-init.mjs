#!/usr/bin/env node
/**
 * SQLite 数据库初始化（standalone 发布包专用）。
 *
 * 1. 目标目录不存在时创建；
 * 2. 缺少 ad_config 表时执行同目录 schema.sql；
 * 3. 已初始化时直接跳过。
 *
 * 用法：node db-init.mjs
 * 依赖：同目录 schema.sql；SSP_DB_PATH 可选，默认 ./data/ssp.db。
 * 环境文件：默认读取当前目录 .env；可用 DB_INIT_ENV 指定应用目录的 .env。
 * 使用 Node 内置 node:sqlite，可被 esbuild 打包为单文件，无需 Prisma。
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

import { loadEnvFile, resolveDatabaseLocation } from "./lib/env.mjs";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));

/**
 * 加载环境文件并返回相对路径的基准目录。
 * 使用 DB_INIT_ENV 时，SSP_DB_PATH 的相对路径按该 .env 所在目录解析，
 * 与应用运行目录保持一致，避免从 db-init 目录执行时写错数据库位置。
 */
function loadInitEnv() {
  const configured = process.env.DB_INIT_ENV?.trim();
  if (!configured) {
    loadEnvFile();
    return process.cwd();
  }

  const envFile = path.resolve(process.cwd(), configured);
  if (!existsSync(envFile)) {
    throw new Error(`DB_INIT_ENV 指定的环境文件不存在：${envFile}`);
  }

  loadEnvFile(envFile);
  console.log(`[db-init] 使用环境文件：${envFile}`);
  return path.dirname(envFile);
}

function main() {
  const baseDir = loadInitEnv();

  const database = resolveDatabaseLocation(process.env, baseDir);
  mkdirSync(database.dataDir, { recursive: true, mode: 0o700 });

  const schemaCandidates = [
    path.join(process.cwd(), "schema.sql"),
    path.join(process.cwd(), "release", "db-init", "schema.sql"),
    path.join(SCRIPT_DIR, "schema.sql"),
  ];
  const schemaPath = schemaCandidates.find((candidate) => existsSync(candidate));
  if (!schemaPath) {
    throw new Error(`未找到 schema.sql（已查找：${schemaCandidates.join(", ")}）`);
  }

  const db = new DatabaseSync(database.databaseFile);
  try {
    const existing = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'ad_config'")
      .get();
    if (existing) {
      console.log("[db-init] 表结构已存在，跳过初始化");
      return;
    }

    db.exec(readFileSync(schemaPath, "utf8"));
    console.log(`[db-init] 已初始化 SQLite 数据库：${database.databaseFile}`);
  } finally {
    db.close();
  }
}

try {
  main();
} catch (error) {
  console.error("[db-init] 数据库初始化失败：", error);
  process.exitCode = 1;
}
