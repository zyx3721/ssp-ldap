<div align="center">

<h1>SSP LDAP</h1>

<p><b>Active Directory 密码自助服务</b> — 修改密码 · 邮件重置 · 审计</p>

<p><b>简体中文</b> · <a href="README.en.md">English</a></p>

面向本地 Active Directory 的密码自助服务。用户修改自己的密码，或通过一次性邮件链接重置忘记的密码；AD、邮件与找回密码、密码规则、限流与审计、站点信息统一在 `/admin` 维护。

<p>
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-16-000000?logo=next.js&logoColor=white&labelColor=1f2937" alt="Next.js 16"></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white&labelColor=1f2937" alt="React 19"></a>
  <a href="https://www.prisma.io/"><img src="https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white&labelColor=1f2937" alt="Prisma 6"></a>
  <a href="https://www.sqlite.org/"><img src="https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white&labelColor=1f2937" alt="SQLite"></a>
  <a href="deploy/"><img src="https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white&labelColor=1f2937" alt="Docker"></a>
</p>

<p>
  <b><a href="#项目预览">项目预览</a></b> ·
  <a href="#它做什么">它做什么</a> ·
  <a href="#怎么工作">怎么工作</a> ·
  <a href="#技术栈">技术栈</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#部署">部署</a> ·
  <a href="#权限模型">权限</a> ·
  <a href="#数据与安全">安全</a> ·
  <a href="#常见问题">常见问题</a> ·
  <a href="#项目结构">项目结构</a>
</p>

</div>

---

SSP LDAP 面向内网 Active Directory，目标是让改密和找回密码留在可控的基础设施内。用户、密码和账号状态以 AD 为唯一事实来源；应用只在 SQLite 中保存配置、审计与品牌资源，不维护本地用户表。

## 项目预览

以下按页面说明主要能力。

### 用户页面

![用户页](.github/images/user-page.png)

- **修改密码**：登录名、旧密码、新密码；实时显示密码规则与 zxcvbn 强度。
- **申请重置**：登录名 + 邮箱，发送一次性重置链接。
- **设置新密码**：校验令牌后写入 AD。

### 管理后台

![管理页](.github/images/admin-overview.png)

- **概览**：AD、SMTP、重置能力与最近审计。
- **AD 目录**：域控地址、Base DN、过滤器、服务账号、CA 证书、写入身份；可选兼容旧版 TLS（TLS 1.0/1.1，默认关闭）。
- **邮件与找回密码**：SMTP、发件人、公共地址、邮件模板、找回密码开关与令牌有效期。
- **密码规则**：长度、字符类别、禁止字符/词、可选的 zxcvbn 强度预检。
- **限流与审计**：改密、重置申请、管理登录的限流参数与审计保留天数；应用启动后每小时自动清理过期日志，修改保留天数并保存时也会立即清理。
- **站点信息**：站点名称、图标、背景图、背景透明度与页脚；图片选择后仅本地预览，保存时才上传。
- **审计日志**：搜索、动作/结果/时间筛选、分页、XLSX/XLS/CSV/TXT 导出与按筛选清空；配置保存记录变更字段名。

## 它做什么

SSP LDAP 只解决两件事：

1. **修改密码**：用户知道旧密码时，用自己的 AD 账号完成绑定并写入新密码。
2. **忘记密码重置**：用户不知道旧密码时，通过 AD 中登记的邮箱收到一次性链接，由专用服务账号完成重置。

不包含验证码、短信、安全问题、SSH Key、自定义密码字段、用户注册或对外 REST API。

同一件事，用脚本/手工和用 SSP LDAP 的差别：

| 场景       | 手工 / 脚本                    | 用 SSP LDAP                                  |
| ---------- | ------------------------------ | -------------------------------------------- |
| 改密入口   | 远程桌面、命令行或管理员代操作 | 浏览器自助完成                               |
| 密码规则   | 口头约定或脚本分散校验         | 后台统一配置，前后端按同一规则预检           |
| 忘记密码   | 管理员手工重置                 | 一次性邮件链接，按 `pwdLastSet` 自动失效     |
| 操作留痕   | 分散在系统日志                 | 统一审计、筛选、导出与清理                   |
| AD 权限    | 共用高权限账号                 | 专用服务账号，按最小权限委派                 |
| 配置与密钥 | 散落在配置文件或脚本           | SQLite 保存配置，敏感字段以 AES-256-GCM 加密 |

## 怎么工作

```text
                    浏览器
                      │ HTTPS
                      ▼
            ┌───────────────────────┐
            │  Nginx / 反向代理      │
            │  Next.js 16 App Router │
            │  页面 + Route Handlers │
            └───────────┬───────────┘
                        │
          ┌─────────────┼─────────────┐
          ▼             ▼             ▼
    AD 适配层       SMTP 适配层      Prisma
    LDAPS/StartTLS  SMTP/TLS        SQLite
          │             │             │
          ▼             ▼             ▼
  Active Directory  邮件服务器    data/ssp.db
```

- **请求链路** — 页面和 API 都由 Next.js Route Handlers 处理；改密、重置、审计与配置读写落在 `src/server/services/` 与对应适配层。
- **数据来源** — Active Directory 保存用户、密码、邮箱与账号状态；SQLite 保存应用配置、审计日志与品牌资源。
- **敏感配置** — AD 绑定密码与 SMTP 密码使用 `SSP_SECRET_KEY` 派生的 AES-256-GCM 密钥加密后入库，接口只返回是否已配置。
- **外部服务** — AD 与 SMTP 是运行必需项；配置完成后可在管理后台分别执行连接测试与测试邮件。

### 修改密码

1. 服务账号查询用户 DN、邮箱与 `pwdLastSet`。
2. 用户 DN + 旧密码建立独立连接绑定，验证旧密码。
3. 本地密码规则预检通过后，对 `unicodePwd` 执行删除旧值 + 添加新值。
4. 按配置清除 `lockoutTime`、发送通知邮件并写入审计。

### 忘记密码重置

1. 服务账号查询用户与 AD 邮箱，生成 AES-256-GCM 加密的无状态令牌。
2. 令牌携带登录名、过期时间与签发时的 `pwdLastSet`，通过 SMTP 发送可点击链接。
3. 用户提交新密码时重新读取 AD 当前 `pwdLastSet`；不一致则链接失效。
4. 服务账号执行 `replace unicodePwd`；成功后 `pwdLastSet` 变化，同一令牌无法再次使用。

密码写入必须使用 LDAPS 或 StartTLS。AD 会拒绝明文连接上的 `unicodePwd` 修改。

## 技术栈

| 领域     | 选型                               | 说明                                             |
| -------- | ---------------------------------- | ------------------------------------------------ |
| 运行时   | Node.js 22.13+ / TypeScript        | 与 pnpm 工程链一致                               |
| 框架     | Next.js 16 App Router              | 页面与 API 一体，standalone 部署                 |
| UI       | React 19 + Tailwind CSS 4 + Lucide | 项目内 Toast、Tooltip、Modal、分页与日期选择器   |
| AD       | `ldapts` 9                         | LDAPS/StartTLS、bind/search/modify、`unicodePwd` |
| 邮件     | Nodemailer 10                      | SMTP/TLS、测试发送                               |
| 校验     | zod                                | 请求体与配置分区 schema                          |
| 会话     | jose                               | 管理后台 HttpOnly JWT                            |
| 加密     | Node `crypto`                      | AES-256-GCM 加密配置与重置令牌                   |
| 数据     | Prisma 6 + SQLite                  | 配置、审计、品牌资源统一入库                     |
| 数据获取 | SWR                                | 管理后台审计分页与筛选                           |
| 测试     | Vitest                             | 单元测试；AD 集成需真实测试域                    |

## 快速开始

### 前置条件

- Node.js 22.13+
- pnpm 12+
- 可访问的 AD 域控（LDAPS 636 推荐）
- SMTP 服务器

### 安装与启动

```bash
pnpm install

cp .env.example .env
# 生成两个随机密钥，填入 .env
openssl rand -base64 32
openssl rand -base64 32

pnpm db:setup   # 首次部署：创建数据库、生成 Prisma Client、同步结构
pnpm dev
```

访问：

- 用户页面：<http://localhost:3000/>
- 管理后台：<http://localhost:3000/admin>

> `pnpm db:setup` 在数据库尚未初始化时执行一次，完成数据目录创建、Prisma Client 生成与表结构同步。之后的 `pnpm dev` / `pnpm build` 会在 Prisma Client 缺失或 `prisma/schema.prisma` 更新时自动生成，但不会同步表结构。
>
> 区别：`pnpm db:generate` 只生成 Prisma Client；`pnpm db:setup` 是完整初始化，包含数据目录、Client 与表结构。
>
> `pnpm db:reset --yes` 会清空全部数据，仅在明确需要重新初始化的环境执行。

### 首次配置

1. AD 目录：填写域控地址、Base DN、用户过滤器、服务账号、CA 证书。
2. 邮件与找回密码：填写 SMTP、发件人、公共访问地址，按需开启找回密码并设置令牌有效期。
3. 密码规则：按需设置本地预检规则。
4. 限流与审计：设置改密、重置申请、管理登录限流与审计参数。
5. 站点信息：设置名称、图标、背景、透明度与页脚。
6. 在 AD 页面执行连接测试，在邮件页面发送测试邮件。
7. 用测试用户完成一次改密与一次邮件重置。

### 开发与清理脚本

```bash
pnpm lint            # ESLint
pnpm exec tsc --noEmit # TypeScript 类型检查
pnpm format:check    # Prettier
pnpm build           # 生产构建
pnpm db:init         # 创建数据目录与 SQLite 文件
pnpm db:generate     # 生成 Prisma Client
pnpm db:push         # 同步 SQLite 表结构
pnpm db:reset --yes  # 清空并重建数据库
pnpm db:studio       # Prisma Studio
```

审计日志按后台配置的保留天数由应用内巡检自动清理：启动时补跑一次，之后每小时检查一次；修改保留天数并保存时也会立即清理。

Windows 清理脚本：

```powershell
# 只预览，不删除
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-ssp-ldap.ps1 -DryRun

# 交互确认后清理 .next、tsconfig.tsbuildinfo、Prisma Client 与 node_modules
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-ssp-ldap.ps1

# 保留依赖，只清理缓存与 Prisma Client
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-ssp-ldap.ps1 -SkipNodeModules

# 保留 Prisma Client
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-ssp-ldap.ps1 -SkipGenerated
```

也可双击 `scripts/clean-ssp-ldap.bat`。脚本不会删除 `data/`、`.env`、SQLite 数据库与业务源码。完整说明见 [`scripts/README.md`](scripts/README.md)。

### 环境变量

| 变量                      | 必填 | 说明                                              |
| ------------------------- | ---- | ------------------------------------------------- |
| `SSP_ADMIN_KEY`           | 是   | 管理后台访问密钥，至少 8 位，建议 32 位随机       |
| `SSP_SECRET_KEY`          | 是   | 配置加密、重置令牌、管理 JWT 的根密钥，至少 16 位 |
| `SSP_DB_PATH`             | 否   | SQLite 文件路径，默认 `./data/ssp.db`             |
| `SESSION_TTL_HOURS`       | 否   | 管理后台会话空闲超时（小时），支持小数，默认 12   |
| `SSP_CONTEXT_PATH`        | 否   | 管理后台访问路径，默认 `/admin`；支持多级路径，结尾 `/` 自动去掉 |
| `SSP_ADMIN_ENTRY_PUBLIC`  | 否   | 是否在公开页面显示管理入口，`true` 显示（大小写不敏感），默认 `false` |
| `RUN_DB_INIT`             | 否   | 仅 Docker Compose：设为 `true` 时首次启动建表     |

数据库位置由 `SSP_DB_PATH` 决定，默认 `./data/ssp.db`；Prisma 需要的连接串由服务端根据 `SSP_DB_PATH` 内部生成。

管理后台默认使用 `/admin`；设置 `SSP_CONTEXT_PATH`（如 `/admin/admin`）后请改用新路径访问，默认的 `/admin` 将返回 404。该值必须是以 `/` 开头且包含后续字符的路径，仅配置 `/` 会导致启动失败。

公开页面右上角的管理入口默认隐藏，设置 `SSP_ADMIN_ENTRY_PUBLIC=true` 后显示。除上述基础设施变量外，所有业务配置都在管理后台中维护，不依赖环境变量文件。

## 部署

只保留两种方式：**Docker Compose 部署**（推荐）与 **Release 压缩包部署**。完整的 Linux 服务器部署（Release 包 + systemd + Nginx + 在线更新）见 [docs/Linux部署指南.md](docs/Linux部署指南.md)。源码编译直跑见上方开发章节。

### 方式一：Docker Compose 部署

`deploy/docker-compose.yml` 启动 ssp-ldap，数据库保存在 `deploy/data`。首次部署：

```bash
cp deploy/.env.example deploy/.env
# 编辑 .env，填入 SSP_ADMIN_KEY / SSP_SECRET_KEY
docker compose -f deploy/docker-compose.yml up -d
```

数据库为空时初始化一次（创建数据库、同步表结构）：

```bash
docker compose -f deploy/docker-compose.yml exec ssp-ldap node /app/db-init.mjs
```

也可以在 `.env` 中设置 `RUN_DB_INIT=true`，让容器首次启动时自动初始化；完成后删除该变量并重启即可。重复执行是幂等的，已存在的库会自动跳过。

- 应用监听 3000，`deploy/data` 挂载到 `/app/data`。
- SQLite 文件位于 `/app/data/ssp.db`。
- 不需要单独的数据库容器。

服务管理：

```bash
docker compose -f deploy/docker-compose.yml ps
docker compose -f deploy/docker-compose.yml logs -f ssp-ldap
docker compose -f deploy/docker-compose.yml restart ssp-ldap
docker compose -f deploy/docker-compose.yml down
```

升级到新镜像：

```bash
docker compose -f deploy/docker-compose.yml pull
docker compose -f deploy/docker-compose.yml up -d
```

需要域名时，可参考 `deploy/nginx.conf` 反向代理到 `127.0.0.1:3000`；正式环境 HTTPS 证书与 443 配置见 [Linux 部署指南第 9.1 节](docs/Linux部署指南.md#91-使用-https推荐)。

### 方式二：Release 压缩包部署

前往 [GitHub Releases](https://github.com/zyx3721/ssp-ldap/releases) 下载对应压缩包：

| 文件                             | 用途                                    |
| -------------------------------- | --------------------------------------- |
| `ssp-ldap-<版本>.tar.gz`         | x86_64 standalone 应用包，解压后直接运行 |
| `ssp-ldap-<版本>-arm64.tar.gz`   | arm64 standalone 应用包，解压后直接运行  |
| `ssp-ldap-db-init-<版本>.tar.gz` | 数据库初始化包，首次部署执行一次        |
| `SHA256SUMS`                     | 校验和                                  |

**1. 校验下载**

```bash
VERSION=1.0.4
mkdir -p /data/ssp-ldap && cd /data/ssp-ldap
case "$(uname -m)" in
  aarch64|arm64) APP_PKG="ssp-ldap-${VERSION}-arm64.tar.gz" ;;
  *) APP_PKG="ssp-ldap-${VERSION}.tar.gz" ;;
esac
grep -E " (${APP_PKG}|ssp-ldap-db-init-${VERSION}\.tar\.gz)$" SHA256SUMS | sha256sum -c -
```

**2. 解压**

```bash
mkdir -p app db-init
case "$(uname -m)" in
  aarch64|arm64) APP_PKG="ssp-ldap-${VERSION}-arm64.tar.gz" ;;
  *) APP_PKG="ssp-ldap-${VERSION}.tar.gz" ;;
esac
tar -xzf "$APP_PKG" -C app --strip-components=1
tar -xzf ssp-ldap-db-init-${VERSION}.tar.gz -C db-init --strip-components=1
```

目录结构：

```text
/data/ssp-ldap/
├── app/
│   ├── server.js              # standalone 入口
│   ├── node_modules/          # 已内置运行时依赖
│   ├── .next/                 # 服务端产物与静态资源
│   ├── public/
│   ├── src/generated/prisma/  # Prisma Client 与查询引擎
│   └── VERSION
└── db-init/
    ├── db-init.mjs
    ├── schema.sql
    └── .env.example
```

**3. 配置**

```bash
cd /data/ssp-ldap/app
cp .env.example .env
vim .env   # 至少设置 SSP_ADMIN_KEY / SSP_SECRET_KEY
```

**4. 首次初始化数据库**

初始化脚本可以复用应用目录的 `.env`：

```bash
DB_INIT_ENV=/data/ssp-ldap/app/.env node /data/ssp-ldap/db-init/db-init.mjs
```

脚本会创建 SQLite 文件并执行 `schema.sql` 建表；检测到 `ad_config` 表时自动跳过，可重复执行。`SSP_DB_PATH` 使用相对路径时，按该 `.env` 所在目录解析。

**5. 启动**

```bash
cd /data/ssp-ldap/app
HOSTNAME=0.0.0.0 PORT=3000 node server.js
```

需要常驻时交给 systemd：

```ini
# /etc/systemd/system/ssp-ldap.service
[Unit]
Description=SSP LDAP
After=network.target

[Service]
Type=simple
WorkingDirectory=/data/ssp-ldap/app
Environment=HOSTNAME=0.0.0.0
Environment=PORT=3000
ExecStart=/usr/bin/node server.js
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
systemctl daemon-reload && systemctl enable --now ssp-ldap
```

**6. 访问**

控制台 `http://服务器地址:3000`，健康检查 `GET /api/health`。需要域名时，可参考 `deploy/nginx.conf` 反向代理到 `127.0.0.1:3000`；HTTPS 配置见 [Linux 部署指南第 9.1 节](docs/Linux部署指南.md#91-使用-https推荐)。

### 在线更新

Release 包部署可使用仓库中的 [`scripts/update-ssp-ldap.sh`](scripts/update-ssp-ldap.sh)：读取 GitHub Release、下载校验并替换 `app`/`db-init`、保留 `.env`、重启并健康检查，失败自动回滚。systemd 部署使用 `SYSTEMD_SERVICE=ssp-ldap`，run 脚本部署使用 `INSTALL_DIR=/data/ssp-ldap`。完整步骤见 [docs/Linux部署指南.md](docs/Linux部署指南.md)。

## 权限模型

AD 写入分两条路径，权限要求不同：

| 路径         | 用户是否知道旧密码 | 绑定身份         | 写入身份                   | AD 权限                                       |
| ------------ | ------------------ | ---------------- | -------------------------- | --------------------------------------------- |
| 修改密码     | 知道               | 用户 DN + 旧密码 | 用户自己（推荐）或服务账号 | 用户可改自己的密码；服务账号需 Reset Password |
| 忘记密码重置 | 不知道             | 无法绑定用户     | 服务账号                   | 目标 OU 上的 Reset Password                   |

重置功能必须有专用服务账号。不要使用 Domain Admin，按最小权限委派。

### 1. LDAPS

AD 不允许在未加密连接上修改 `unicodePwd`。请为域控配置 LDAPS 636（推荐），或确认 StartTLS 389 在目标域可用。

- 内部 CA 签发证书：将根证书/中间证书 PEM 填入管理后台「CA 证书」。
- 自签名证书：将域控证书 PEM 填入；不建议关闭证书校验。
- 负载均衡：LDAPS 需要四层透传，证书 SAN 必须与连接主机名一致。

### 2. 服务账号权限

忘记密码重置必须使用专用 AD 服务账号。不要使用 Domain Admin，按最小权限委派：

- 读取用户属性：`mail`、`proxyAddresses`、`pwdLastSet`、`userAccountControl`、`lockoutTime`、`objectClass`；
- 目标 OU 上委派 **Reset Password**（写 `unicodePwd`）；
- 「改密/重置后解锁」默认启用：写 `lockoutTime`；
- 如启用「重置后要求下次登录改密」：写 `pwdLastSet`。

修改密码默认使用服务账号（管理员重置语义）；如希望普通用户使用自己的 AD 连接写入，可在后台切换为「用户自己」。「允许过期密码改密」默认启用，覆盖新用户首次登录必须改密与密码过期场景。

### 3. 用户过滤器

必须包含 `{login}` 占位符，例如：

```text
(&(objectClass=user)(sAMAccountName={login}))
```

登录名会按 RFC 4515 转义，不会直接拼接进过滤器。

## 数据与安全

### 数据文件

```text
data/
└── ssp.db     # SQLite：配置、加密后的 AD/SMTP 密码、审计日志、品牌资源
```

- `data/` 必须放在持久卷；容器重建不能丢。
- 备份建议先停止应用（或使用 SQLite 在线备份），再复制 `ssp.db` 以及可能存在的 `ssp.db-wal`、`ssp.db-shm`。
- `SSP_SECRET_KEY` 单独保存在密码管理器；丢失后数据库中的 `secrets` 密文无法解密，需要在后台重新填写 AD/SMTP 密码。

### 安全措施

- 管理密钥只存环境变量；服务端 SHA-256 + `timingSafeEqual` 比较，不写日志、不返回前端。
- 管理会话为 HttpOnly JWT，用户无操作超过 `SESSION_TTL_HOURS` 后过期（默认 12 小时，支持小数）；页面活动会节流续期，Cookie 至少保留 30 天用于识别过期会话并提示重新登录。HTTPS 访问时根据 `X-Forwarded-Proto` 设置 Secure；修改 `SESSION_TTL_HOURS` 需重启生效，修改 `SSP_ADMIN_KEY` 后旧会话自动失效。
- 重置令牌为 AES-256-GCM 加密的自包含令牌，携带签发时的 `pwdLastSet`；重置成功后 `pwdLastSet` 变化，同一令牌自动失效。
- 重置申请默认返回统一提示，避免账号枚举。
- 管理登录未达到限流时提示「访问密钥不正确」；达到限流后按剩余时间提示「尝试过于频繁，请于 xx 分钟后重试」。
- 限流为进程内固定窗口，单实例有效；重启后计数清零。
- 「兼容旧版 TLS」默认关闭；仅在域控无法启用 TLS 1.2 时使用，会降低连接安全性。
- 审计不记录密码、令牌、密钥或完整重置链接；AD/SMTP 密码只以密文保存在 SQLite。
- 生产环境请使用 HTTPS；管理后台路径（默认 `/admin`）可在 Nginx 层再加 IP 白名单。

## API

除公开的改密、重置申请、重置确认、健康检查、品牌资源与管理登录接口外，所有 API 都要求管理会话 Cookie。主要分组：

- `/api/password/*`：修改密码、申请邮件重置、确认重置（公开，校验 Origin 并限流）
- `/api/admin/session`：管理后台登录与退出（登录使用 `SSP_ADMIN_KEY`，退出使用管理会话）
- `/api/admin/session/refresh`：管理会话活动续期（`POST`，需有效管理会话）
- `/api/admin/config`、`/api/admin/config/:section`：读取配置、密钥状态与各分区独立 `versions`；保存配置分区（`ad` / `smtp` / `password` / `reset` / `security` / `branding`）时使用对应分区版本
- `/api/admin/ad/test`、`/api/admin/mail/test`：测试 AD 连接/用户查询与发送测试邮件
- `/api/admin/branding/asset`：保存时上传站点图标/背景图（图标 ≤ 2 MB，背景 ≤ 8 MB）；`DELETE` 用于清理保存失败时未写入配置的临时资源
- `/api/admin/audit`、`/api/admin/audit/export`：审计分页、搜索、动作/结果/时间筛选与按筛选清空；导出 XLSX/XLS/CSV/TXT，最多 10000 条
- `/api/branding/asset/:file`：读取站点图标/背景图（公开，长期缓存与 `nosniff`）
- `GET /api/health`：健康检查与数据目录可写检查（公开）

多数 JSON 接口统一返回 `{ ok: true, data }` 或 `{ ok: false, error: { code, message, reason? } }`；`GET /api/health` 返回 `{ status, dataDirWritable }`，`GET /api/branding/asset/:file` 返回图片二进制，`GET /api/admin/audit/export` 返回文件流。

## 数据库

- 结构唯一来源：`prisma/schema.prisma`。
- 配置表：`ad_config`、`smtp_config`、`password_config`、`reset_config`、`security_config`、`branding_config`，每个后台配置页对应一张单行表，各自维护独立 `version`；`data` 保存该分区 JSON，AD/SMTP 密码以 AES-256-GCM 密文保存在 `secret`。
- 其他表：`audit_log`、`branding_asset`。
- 开发环境：`pnpm db:push` 同步表结构。
- 容器与离线发布：Docker/CI 使用 `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script` 生成 `schema.sql`，与打包后的 `db-init.mjs` 放在同一目录，由首次启动执行。
- `schema.sql` 是**派生 SQL**：结构来源仍是 `prisma/schema.prisma`，不提交。修改 schema 后必须重新构建镜像或发布包。
- 数据库按当前 `prisma/schema.prisma` 初始化；首次部署或重建数据库时执行 `pnpm db:setup` 或 `db-init` 建表。

## 常见问题

### `schema.sql` 如何生成？

Docker 构建与 CI 发布会执行：

```bash
pnpm exec prisma migrate diff \
  --from-empty \
  --to-schema-datamodel prisma/schema.prisma \
  --script > schema.sql
```

生成结果与打包后的 `db-init.mjs` 放在同一目录：Docker 镜像为 `/app/schema.sql`，离线包为 db-init 压缩包内文件。`schema.sql` 不提交，修改 `prisma/schema.prisma` 后必须重新构建。

### 启动时报 Prisma Query Engine 缺失

确认 `src/generated/prisma` 中存在 `libquery_engine-rhel-openssl-1.0.x.so.node`（CentOS 7）或对应平台引擎。执行 `pnpm build` 后重新打包；开发服务占用引擎文件时，先停止服务再执行 `pnpm db:generate`。

### 修改 schema 后 `pnpm dev` 报文件占用

Windows 下开发服务会锁定原生查询引擎。先停止 `pnpm dev`，再执行 `pnpm db:generate` 或重新启动；`scripts/ensure-prisma.mjs` 会在缺失或 schema 更新时自动生成。

### 如何复用应用 `.env` 初始化数据库？

在发布包目录执行：

```bash
DB_INIT_ENV=$PWD/.env node ../db-init/db-init.mjs
```

`SSP_DB_PATH` 使用相对路径时，按该 `.env` 所在目录解析。未设置 `DB_INIT_ENV` 时，`db-init.mjs` 读取当前工作目录的 `.env`。

### 忘记管理密钥怎么办？

`SSP_ADMIN_KEY` 只保存在环境变量中。修改环境变量并重启应用后，使用新密钥登录，旧管理会话自动失效。

### 能否多实例部署？

不支持。SQLite 与进程内限流按单实例设计；多副本需要共享数据库、限流与令牌状态。

## 项目结构

```text
ssp-ldap/
├── src/
│   ├── app/                      # 页面与 Route Handlers
│   ├── components/               # public / admin / ui
│   ├── lib/                      # 客户端请求、管理路径、格式化、共享类型
│   ├── proxy.ts                  # 管理后台上下文路径重写与默认路径隐藏
│   ├── instrumentation.ts        # 启动时校验环境变量并启动清理任务
│   ├── server/
│   │   ├── ad/                   # LDAP 连接、用户、密码写入、错误映射
│   │   ├── auth/                 # 管理 JWT、AES-GCM、重置令牌
│   │   ├── config/               # 环境变量、schema、SQLite 配置存储
│   │   ├── db/                   # Prisma Client
│   │   ├── http/                 # 响应、错误、Origin、IP、限流
│   │   ├── mail/                 # SMTP 与模板
│   │   ├── password/             # 本地密码规则
│   │   └── services/             # 改密、重置、审计、导出
│   └── generated/prisma/         # 生成客户端，禁止手工修改
├── prisma/schema.prisma          # 唯一数据库结构来源
├── deploy/                       # Dockerfile、Compose、入口脚本、Nginx
├── scripts/
│   ├── with-db.mjs               # 加载环境变量并执行 Prisma 命令
│   ├── ensure-prisma.mjs         # 缺失/过期时生成 Prisma Client
│   ├── init-sqlite.mjs           # 创建数据目录与 SQLite 文件
│   ├── db-init.mjs               # 容器/发布包首次建表（node:sqlite）
│   ├── reset-db.mjs              # 清空并重建数据库
│   ├── prepare-standalone.mjs    # 清理 .env/data、补依赖并改写符号链接
│   ├── package-standalone.sh     # 打包 x86_64/arm64 standalone 发布包
│   ├── run-ssp-ldap.sh           # Linux standalone 启停脚本
│   ├── update-ssp-ldap.sh        # Linux 在线更新脚本
│   ├── lib/env.mjs               # 读取 .env 与解析 SSP_DB_PATH
│   ├── clean-ssp-ldap.ps1        # Windows 清理脚本
│   └── clean-ssp-ldap.bat        # 双击入口
├── data/ssp.db                   # 运行时 SQLite，gitignore，Docker 挂载
├── docs/                         # Linux 部署、运维与核心功能逻辑文档
├── verchanglog/                  # 版本更新日志
├── .github/workflows/            # CI/CD
├── README.md                     # 中文说明
└── README.en.md                  # English
```

## 文档

| 文档                                    | 内容                                             |
| --------------------------------------- | ------------------------------------------------ |
| [快速开始](#快速开始)                   | 本地安装、数据库初始化与首次配置                 |
| [部署](#部署)                           | Docker Compose、Release 压缩包与 CentOS 7 兼容   |
| [Linux 部署指南](docs/Linux部署指南.md) | Release 包、systemd、Nginx、备份、升级与在线更新 |
| [核心功能逻辑说明](docs/核心功能逻辑说明.md) | 配置、改密、重置、限流、审计与部署的跨模块规则 |
| [权限模型](#权限模型)                   | AD 写入路径、LDAPS、服务账号与用户过滤器         |
| [数据与安全](#数据与安全)               | SQLite 数据文件、密钥保管与安全措施              |
| [scripts/README.md](scripts/README.md)  | 脚本清单、数据库初始化、运行与在线更新脚本       |
| [English README](README.en.md)          | 英文版说明                                       |

## 版本历史

| 版本 | 日期 | 说明 |
| ---- | ---- | ---- |
| [v1.0.4](verchanglog/v1.0.4.md) | 2026-12-14 | 修订版本：公开页管理入口开关、可配置管理后台路径 |
| [v1.0.3](verchanglog/v1.0.3.md) | 2026-12-14 | 修订版本：审计日志工具栏单行横向滚动 |
| [v1.0.2](verchanglog/v1.0.2.md) | 2026-12-14 | 修订版本：隐藏公开页管理入口、审计登录名提示 |
| [v1.0.1](verchanglog/v1.0.1.md) | 2026-12-14 | 修订版本：AD 单地址、重置邮件异步化、概览提示 |
| [v1.0.0](verchanglog/v1.0.0.md) | 2026-12-13 | 首次发布：改密、邮件重置、审计与管理后台 |

## 致谢

感谢以下开源项目与技术社区：

- [Next.js](https://nextjs.org/) — React 全栈框架，提供 App Router 与服务端渲染
- [React](https://react.dev/) — 用户界面构建库
- [Tailwind CSS](https://tailwindcss.com/) — 原子化 CSS 框架
- [Prisma](https://www.prisma.io/) — TypeScript ORM 与数据库工具链
- [SQLite](https://www.sqlite.org/) — 嵌入式关系型数据库
- [ldapts](https://github.com/ldapts/ldapts) — LDAP 客户端，处理 LDAPS/StartTLS、bind/search/modify 与 `unicodePwd` 写入
- [Nodemailer](https://nodemailer.com/) — SMTP 邮件发送与 TLS
- [zod](https://zod.dev/) — TypeScript 数据校验
- [jose](https://github.com/panva/jose) — JWT 签发与校验
- [SWR](https://swr.vercel.app/) — 数据请求与缓存
- [Lucide](https://lucide.dev/) — 图标库
- [zxcvbn](https://github.com/dropbox/zxcvbn) — 密码强度评估
- [clsx](https://github.com/lukeed/clsx) / [tailwind-merge](https://github.com/dcastil/tailwind-merge) — className 组合与冲突处理
- [Vitest](https://vitest.dev/) — 单元测试框架
- [esbuild](https://esbuild.github.io/) — 构建与打包
- [LTB Self Service Password](https://github.com/ltb-project/self-service-password) — 行为设计参考

## 许可证

本项目采用 [MIT License](LICENSE) 开源协议，可自由使用、复制、修改、合并、发布、分发、再许可与销售，只需在所有副本或重要部分中保留版权声明与许可声明。

## 联系方式

- **Email**：416685476@qq.com
- **GitHub Issues**：[zyx3721/ssp-ldap/issues](https://github.com/zyx3721/ssp-ldap/issues)
- **项目主页**：[github.com/zyx3721/ssp-ldap](https://github.com/zyx3721/ssp-ldap)

---

**⭐ 如果这个项目对您有帮助，欢迎 Star 支持！**
