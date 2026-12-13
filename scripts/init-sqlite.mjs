#!/usr/bin/env node
/**
 * 确保 SQLite 数据目录与数据库文件存在。
 * 用法：node scripts/init-sqlite.mjs
 */
import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

import { loadEnvFile, resolveDatabaseLocation } from "./lib/env.mjs";

loadEnvFile();

const database = resolveDatabaseLocation();
mkdirSync(database.dataDir, { recursive: true, mode: 0o700 });

const db = new DatabaseSync(database.databaseFile);
db.close();

console.log(`[db:init] SQLite 文件已就绪：${database.databaseFile}`);
