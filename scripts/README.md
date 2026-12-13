# scripts 目录说明

本目录存放开发、构建、数据库初始化、清理与 Linux 运行/更新脚本。`package.json` 脚本与手动脚本分开列出。

## 运行时脚本

| 文件                     | 作用                                                           | 调用方                                                              |
| ------------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------- |
| `with-db.mjs`            | 读取 `.env`，解析 `SSP_DB_PATH` 并执行子命令                   | `dev` / `build` / `start` / `db:generate` / `db:push` / `db:studio` |
| `ensure-prisma.mjs`      | Prisma Client 缺失、schema 更新或缺少 CentOS 7 引擎时自动生成  | `dev` / `build`                                                     |
| `init-sqlite.mjs`        | 创建数据目录与空 SQLite 数据库文件                             | `db:init` / `db:setup`                                              |
| `db-init.mjs`            | standalone 发布包首次建表；支持 `DB_INIT_ENV` 复用应用 `.env`  | Docker `entrypoint.sh` / 发布包                                     |
| `reset-db.mjs`           | 删除数据库文件并重新执行 `prisma db push`，需 `--yes`          | `db:reset`                                                          |
| `prepare-standalone.mjs` | 清理 standalone 中的 `.env`/`data`，补全依赖并改写绝对符号链接 | Docker 构建 / CI 打包                                               |
| `package-standalone.sh`  | 打包 standalone 应用，支持传入 arm64 等产物后缀                | CI x86_64 / arm64 打包                                              |
| `lib/env.mjs`            | 共享 `.env` 读取与 `SSP_DB_PATH` 解析逻辑                      | `with-db.mjs` / `db-init.mjs` / 其余数据库脚本                      |

`pnpm dev` 与 `pnpm build` 会先执行 `ensure-prisma.mjs`：如果 `src/generated/prisma` 缺失、`prisma/schema.prisma` 比生成结果新，或缺少 CentOS 7 查询引擎，就自动执行 `prisma generate`。它只生成代码，不会创建数据库、同步表结构或写入配置。

## 清理脚本

| 文件                 | 作用                                                                           |
| -------------------- | ------------------------------------------------------------------------------ |
| `clean-ssp-ldap.ps1` | 清理 `.next`、`tsconfig.tsbuildinfo`、`src/generated/prisma` 与 `node_modules` |
| `clean-ssp-ldap.bat` | 双击启动 PowerShell 清理脚本                                                   |

默认清理：

- `.next`
- `tsconfig.tsbuildinfo`
- `src/generated/prisma`
- `node_modules`

不会删除：

- `data/` 与 `data/ssp.db`
- `.env` / `.env.local`
- 业务源码

PowerShell 用法：

```powershell
# 只预览
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-ssp-ldap.ps1 -DryRun

# 交互确认后清理
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-ssp-ldap.ps1

# 跳过确认
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-ssp-ldap.ps1 -Yes

# 保留依赖
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-ssp-ldap.ps1 -SkipNodeModules

# 保留 Prisma Client
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-ssp-ldap.ps1 -SkipGenerated
```

清理 `node_modules` 后需要重新执行：

```bash
pnpm install
pnpm dev
```

只清理 `.next` 时直接执行 `pnpm dev` 即可。清理前建议停止 `pnpm dev` / `pnpm start`，避免文件占用。

## 运行与在线更新脚本

脚本用于 Linux 服务器上的 standalone 部署，不包含在 Release 压缩包内；从仓库 `scripts/` 获取，复制到安装目录或直接执行。

| 文件                 | 作用                                                                 | 使用方式 |
| -------------------- | -------------------------------------------------------------------- | -------- |
| `run-ssp-ldap.sh`    | 通过 PID 文件启停 standalone 应用，日志写入安装目录                  | 手动执行 |
| `update-ssp-ldap.sh` | 从 GitHub Release 下载、校验、替换 `app`/`db-init`、重启并做健康检查 | 手动执行 |

### run-ssp-ldap.sh

```bash
sudo INSTALL_DIR=/data/ssp-ldap /data/ssp-ldap/run-ssp-ldap.sh start
sudo INSTALL_DIR=/data/ssp-ldap /data/ssp-ldap/run-ssp-ldap.sh status
sudo INSTALL_DIR=/data/ssp-ldap /data/ssp-ldap/run-ssp-ldap.sh stop
sudo INSTALL_DIR=/data/ssp-ldap /data/ssp-ldap/run-ssp-ldap.sh restart
```

- 可选环境变量：`INSTALL_DIR`（默认 `/data/ssp-ldap`）、`NODE_BIN`（默认 `node`）、`APP_HOST`（默认 `0.0.0.0`）、`PORT`（默认 `3001`）。
- PID 文件：`INSTALL_DIR/ssp-ldap.pid`；日志：`INSTALL_DIR/ssp-ldap.log`。
- systemd 与 run 脚本二选一，不要同时管理同一个进程。

### update-ssp-ldap.sh

```bash
# systemd 部署
sudo SYSTEMD_SERVICE=ssp-ldap bash scripts/update-ssp-ldap.sh --check
sudo SYSTEMD_SERVICE=ssp-ldap bash scripts/update-ssp-ldap.sh

# run 脚本部署
sudo INSTALL_DIR=/data/ssp-ldap bash scripts/update-ssp-ldap.sh --check
sudo INSTALL_DIR=/data/ssp-ldap bash scripts/update-ssp-ldap.sh
```

可选环境变量：

| 变量              | 默认值                        | 说明                                                 |
| ----------------- | ----------------------------- | ---------------------------------------------------- |
| `INSTALL_DIR`     | `/data/ssp-ldap`              | 安装目录                                             |
| `SYSTEMD_SERVICE` | 空                            | 设置后通过 `systemctl` 启停；为空时使用 `RUN_SCRIPT` |
| `RUN_SCRIPT`      | `INSTALL_DIR/run-ssp-ldap.sh` | 启停脚本路径                                         |
| `PORT`            | `3000`                        | 健康检查端口                                         |
| `GH_TOKEN`        | 空                            | GitHub Token，提高 API 限额                          |
| `GH_PROXY_PREFIX` | 空                            | GitHub 代理前缀                                      |

- `update-ssp-ldap.sh --check` 只列出可用版本，不下载、不停止服务。
- 更新流程：下载并校验 → 停止服务 → 保留 `.env` 并替换 `app`/`db-init` → 写回 `VERSION` → 启动 → 健康检查 → 失败自动回滚。
- 脚本拒绝 `app/data` 存在的情况，避免替换应用目录时丢失 SQLite 文件；数据库应位于 `INSTALL_DIR/data`。
- 更新脚本不执行数据库结构变更；不兼容的表结构变更需按 [Linux 部署指南](../docs/Linux部署指南.md) 重新初始化。
- Release 应用包支持 x86_64 与 arm64；更新脚本会按 `uname -m` 自动选择对应包。
- 完整部署步骤见 [docs/Linux部署指南.md](../docs/Linux部署指南.md)。

> AD/SMTP 集成依赖真实环境，本目录不内置冒烟测试或演示数据脚本。

## 数据库脚本说明

- `prisma/schema.prisma` 是唯一结构来源。
- 开发环境使用 `pnpm db:push` 同步 `SSP_DB_PATH` 指向的 SQLite 文件。
- `db:init` 只创建目录和空数据库；`db:setup` 继续执行 `prisma generate` 与 `db:push`。
- Docker/CI 使用 `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script` 生成 `schema.sql`，再与打包后的 `db-init.mjs` 放在同一目录。
- `db-init.mjs` 只负责首次建表；检测到 `ad_config` 表后直接跳过。
- `db-init.mjs` 使用 Node 内置 `node:sqlite`，不依赖 Prisma Client，因此可以被 esbuild 打包成单文件；要求 Node.js 22.13+。
- 审计日志按 `security.auditRetentionDays` 由应用内巡检自动清理：启动时补跑一次，之后每小时检查一次；保存保留天数时也会立即清理。项目不提供独立审计清理命令。
- CentOS 7 运行应用仍需要 `libquery_engine-rhel-openssl-1.0.x.so.node`；`ensure-prisma.mjs` 会检查该文件。

## 发布包初始化与 DB_INIT_ENV

`db-init.mjs` 默认读取当前工作目录的 `.env`。在 `db-init` 目录执行时，可以显式复用应用目录的配置：

```bash
# 在应用目录执行，使用应用自己的 .env
DB_INIT_ENV=$PWD/.env node ../db-init/db-init.mjs
```

```bash
# 在任意目录执行，指向应用目录的 .env
DB_INIT_ENV=/data/ssp-ldap/app/.env node /data/ssp-ldap/db-init/db-init.mjs
```

- `DB_INIT_ENV` 只影响 `db-init.mjs`，不是应用运行时变量。
- 使用 `DB_INIT_ENV` 时，`SSP_DB_PATH` 的相对路径按该 `.env` 所在目录解析，与应用的运行目录一致。
- `schema.sql` 的查找顺序：当前目录、`当前目录/release/db-init/`、`db-init.mjs` 所在目录。
- 已初始化（存在 `ad_config` 表）时直接跳过，可重复执行。

## 环境变量

应用与脚本只使用以下变量：

| 变量             | 作用                                              |
| ---------------- | ------------------------------------------------- |
| `SSP_ADMIN_KEY`  | 管理后台访问密钥，至少 8 位                       |
| `SSP_SECRET_KEY` | 配置加密 / 重置令牌 / 管理 JWT 根密钥，至少 16 位 |
| `SSP_DB_PATH`    | SQLite 文件路径，默认 `./data/ssp.db`             |
| `RUN_DB_INIT`    | 仅 Docker 入口脚本使用，设为 `true` 时首次建表    |
| `DB_INIT_ENV`    | 仅 `db-init.mjs` 使用；指定要复用的 `.env` 路径   |

脚本读取 `.env` 时不覆盖当前 shell 已存在的变量。数据库路径由 `SSP_DB_PATH` 决定；Prisma 所需的 `DATABASE_URL` 由脚本根据 `SSP_DB_PATH` 内部生成。

## 执行前提

- Node.js 22.13+（`node:sqlite` 与 `engines.node` 要求）。
- pnpm 12+，并已执行 `pnpm install`。
- 依赖 Prisma Client 的数据库脚本先执行 `pnpm db:generate`，或直接使用 `pnpm dev` / `pnpm build` 自动生成。
