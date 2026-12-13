import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const schemaPath = path.join(root, "prisma", "schema.prisma");
const generatedEntry = path.join(root, "src", "generated", "prisma", "index.js");
const rhelEngine = path.join(
  root,
  "src",
  "generated",
  "prisma",
  "libquery_engine-rhel-openssl-1.0.x.so.node",
);

let reason = "";
if (!existsSync(generatedEntry)) {
  reason = "未找到 Prisma Client";
} else if (!existsSync(rhelEngine)) {
  reason = "缺少 CentOS 7 兼容的 Prisma 查询引擎";
} else if (statSync(schemaPath).mtimeMs > statSync(generatedEntry).mtimeMs) {
  reason = "prisma/schema.prisma 已更新";
}

if (!reason) {
  process.exit(0);
}

console.log(`[prisma] ${reason}，正在执行 prisma generate ...`);
const result = spawnSync(
  process.execPath,
  [path.join(root, "scripts", "with-db.mjs"), "prisma", "generate"],
  { stdio: "inherit", env: process.env },
);

if (result.status !== 0) {
  console.error("[prisma] 自动生成失败。若开发服务正在运行并占用查询引擎，请先停止服务后重试。");
  process.exit(result.status ?? 1);
}
