# SSP LDAP Linux 部署指南

本文档介绍在 Linux 服务器上使用 GitHub Release 提供的 standalone 应用包部署 SSP LDAP 的完整流程。SSP LDAP 使用 SQLite，不需要单独安装 PostgreSQL、MySQL 或其他数据库服务。

适用版本：v1.0.4 及后续采用相同打包结构的版本。

## 1. 部署方式说明

SSP LDAP 提供两种发布形态：

| 产物                             | 用途                                          |
| -------------------------------- | --------------------------------------------- |
| `ssp-ldap-<版本>.tar.gz`         | x86_64 standalone 应用包，解压后直接运行      |
| `ssp-ldap-<版本>-arm64.tar.gz`   | arm64 standalone 应用包，解压后直接运行       |
| `ssp-ldap-db-init-<版本>.tar.gz` | 数据库初始化包，首次部署执行一次              |
| Docker 镜像                      | 适合不希望安装 Node.js 或需要容器编排的环境   |

本文使用 Release 应用包配合本机 SQLite 部署，通过 systemd 常驻，并由 Nginx 反向代理。源码编译直跑见仓库 `README.md` 的「快速开始」。

## 2. 前置条件

- Linux 服务器，x86_64 或 arm64 架构，建议 1 核 CPU、1 GB 内存以上
- Node.js 22.13+（推荐 22 LTS）
- 具备 `sudo` 权限
- 服务器可访问 GitHub Release 下载地址
- 如需域名与 HTTPS，准备可用的域名和证书

检查 Node.js：

```bash
node -v
```

低于 22.13 时，请先升级 Node.js，或改用 Docker 镜像部署。

## 3. 下载并校验 Release

```bash
mkdir -p /data/ssp-ldap
cd /data/ssp-ldap

VERSION=1.0.4
BASE=https://github.com/zyx3721/ssp-ldap/releases/download/v${VERSION}

case "$(uname -m)" in
  aarch64|arm64) APP_PKG="ssp-ldap-${VERSION}-arm64.tar.gz" ;;
  *) APP_PKG="ssp-ldap-${VERSION}.tar.gz" ;;
esac

curl -LO "${BASE}/${APP_PKG}"
curl -LO ${BASE}/ssp-ldap-db-init-${VERSION}.tar.gz
curl -LO ${BASE}/SHA256SUMS

grep -E " (${APP_PKG}|ssp-ldap-db-init-${VERSION}\.tar\.gz)$" SHA256SUMS | sha256sum -c -
```

确认压缩包与校验和文件位于同一目录，且校验结果为 `OK`。

## 4. 解压发布包

```bash
cd /data/ssp-ldap
mkdir -p app db-init data

case "$(uname -m)" in
  aarch64|arm64) APP_PKG="ssp-ldap-${VERSION}-arm64.tar.gz" ;;
  *) APP_PKG="ssp-ldap-${VERSION}.tar.gz" ;;
esac
tar -xzf "$APP_PKG" -C app --strip-components=1
tar -xzf ssp-ldap-db-init-${VERSION}.tar.gz -C db-init --strip-components=1

# 记录当前版本，供在线更新脚本识别
if [ -f app/VERSION ]; then
  cp app/VERSION VERSION
else
  echo "v1.0.4" > VERSION
fi
```

得到的目录结构：

```text
/data/ssp-ldap/
├── app/
│   ├── server.js
│   ├── node_modules/
│   ├── .next/
│   ├── public/
│   ├── src/generated/prisma/
│   ├── VERSION
│   └── .env.example
├── db-init/
│   ├── db-init.mjs
│   ├── schema.sql
│   └── .env.example
├── VERSION
└── data/
    └── ssp.db
```

`data/` 是 SQLite 数据目录，必须位于 `app/` 之外；在线更新脚本会替换 `app/`，不会触碰 `data/`。

## 5. 配置环境变量

```bash
cd /data/ssp-ldap/app
cp .env.example .env
vim .env
```

基础配置示例：

```ini
SSP_ADMIN_KEY=替换为至少 8 位的随机字符串
SSP_SECRET_KEY=替换为至少 16 位的随机字符串

# SQLite 文件绝对路径
SSP_DB_PATH=/data/ssp-ldap/data/ssp.db

# 可选：管理后台会话空闲超时（小时），支持小数，默认 12；修改后重启生效
# SESSION_TTL_HOURS=12

# 可选：管理后台访问路径，默认 /admin；支持多级路径（如 /admin/admin），结尾 / 会自动去掉
# 自定义后默认的 /admin 将不可访问；不能仅为 /，否则启动报错
# SSP_CONTEXT_PATH=/admin

# 可选：是否在公开页面右上角显示管理入口；true 显示（大小写不敏感），默认 false
# SSP_ADMIN_ENTRY_PUBLIC=false
```

生成随机密钥：

```bash
openssl rand -base64 32
openssl rand -base64 32
```

说明：

- `SSP_ADMIN_KEY` 是管理后台登录密钥，至少 8 位；建议使用 32 位随机值。
- `SSP_SECRET_KEY` 用于配置加密、重置令牌和管理 JWT，至少 16 位；丢失后数据库中的 `secrets` 密文无法解密，需要在后台重新填写 AD/SMTP 密码。
- `SSP_DB_PATH` 必须是绝对路径，并保证运行用户可读写。
- `SESSION_TTL_HOURS` 控制管理后台无操作多久后过期，默认 12 小时，支持小数（0.01-8760）；修改后需重启生效。
- `SSP_CONTEXT_PATH` 控制管理后台访问路径，默认 `/admin`；支持多级路径（如 `/admin/admin`），结尾 `/` 会自动去掉。自定义后默认的 `/admin` 将返回 404；该值必须是以 `/` 开头且包含后续字符的路径，仅配置 `/` 会导致服务启动失败。
- `SSP_ADMIN_ENTRY_PUBLIC` 控制公开页面右上角是否显示管理入口，`true` 显示（大小写不敏感），默认 `false`。
- `RUN_DB_INIT` 只在 Docker 入口脚本中使用；Release 包部署通过 `db-init.mjs` 手动初始化。
- 所有业务配置（AD、SMTP、密码规则、站点信息）在首次登录后的管理后台（默认 `/admin`，可通过 `SSP_CONTEXT_PATH` 修改）维护。

创建并授权数据目录：

```bash
mkdir -p /data/ssp-ldap/data
```

## 6. 初始化数据库

```bash
DB_INIT_ENV=/data/ssp-ldap/app/.env \
  node /data/ssp-ldap/db-init/db-init.mjs
```

脚本会依次完成：

1. 创建 `SSP_DB_PATH` 指向的目录与 SQLite 文件；
2. 执行同目录 `schema.sql`，创建各配置表、`audit_log`、`branding_asset` 等表；
3. 检测到 `ad_config` 表时直接跳过，可重复执行。

数据库按当前 `prisma/schema.prisma` 初始化；如重建数据库，备份后删除旧库并重新执行初始化。

初始化完成后确认数据库文件存在：

```bash
ls -l /data/ssp-ldap/data/ssp.db
```

`db-init.mjs` 只负责建表，不写入管理员账号；管理后台使用 `.env` 中的 `SSP_ADMIN_KEY` 登录。

## 7. 试启动应用

先在前台启动，确认配置和数据库正常：

```bash
cd /data/ssp-ldap/app
HOSTNAME=0.0.0.0 PORT=3000 node server.js
```

另开一个终端验证：

```bash
curl http://127.0.0.1:3000/api/health
```

正常返回：

```json
{ "status": "ok", "dataDirWritable": true }
```

浏览器访问：

```text
http://服务器IP:3000
```

使用 `.env` 中的 `SSP_ADMIN_KEY` 登录管理后台（默认 `/admin`，可通过 `SSP_CONTEXT_PATH` 修改），完成 AD、邮件与找回密码、密码规则、限流与审计、站点信息配置，并执行连接测试和测试邮件。确认无误后按 `Ctrl+C` 停止前台进程，继续配置 systemd。

## 8. 配置 systemd 常驻

创建运行用户：

```bash
sudo useradd --system --home /data/ssp-ldap --shell /usr/sbin/nologin ssp-ldap
```

如果用户已存在，可跳过该命令。

授权目录：

```bash
sudo chown -R ssp-ldap:ssp-ldap /data/ssp-ldap
```

创建服务文件：

```bash
sudo vim /etc/systemd/system/ssp-ldap.service
```

写入：

```ini
[Unit]
Description=SSP LDAP
After=network.target

[Service]
Type=simple
User=ssp-ldap
Group=ssp-ldap
WorkingDirectory=/data/ssp-ldap/app
Environment=NODE_ENV=production
Environment=HOSTNAME=0.0.0.0
Environment=PORT=3000
ExecStart=/usr/bin/node server.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

启动并设置开机自启：

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now ssp-ldap
sudo systemctl status ssp-ldap
```

查看日志：

```bash
sudo journalctl -u ssp-ldap -f
```

### 8.1 使用 run 脚本（可选）

如果不使用 systemd，可从仓库复制启停脚本：

```bash
sudo cp scripts/run-ssp-ldap.sh /data/ssp-ldap/
sudo chmod +x /data/ssp-ldap/run-ssp-ldap.sh
```

```bash
sudo INSTALL_DIR=/data/ssp-ldap /data/ssp-ldap/run-ssp-ldap.sh start
sudo INSTALL_DIR=/data/ssp-ldap /data/ssp-ldap/run-ssp-ldap.sh status
sudo INSTALL_DIR=/data/ssp-ldap /data/ssp-ldap/run-ssp-ldap.sh stop
```

脚本使用 `/data/ssp-ldap/ssp-ldap.pid` 管理进程，日志写入 `/data/ssp-ldap/ssp-ldap.log`。systemd 与 run 脚本二选一，不要同时管理同一个进程。

## 9. 配置 Nginx 反向代理

创建站点配置：

```bash
sudo vim /etc/nginx/conf.d/ssp-ldap.conf
```

```nginx
server {
    listen 80;
    server_name your-domain.com;

    # 站点图标/背景图上传上限为 8 MB，预留余量
    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header Connection "";
        proxy_connect_timeout 60s;
        proxy_send_timeout 120s;
        proxy_read_timeout 120s;
    }
}
```

说明：

- `client_max_body_size` 不小于站点品牌图片的最大上传限制（背景图 8 MB）。
- 不需要 WebSocket 或长连接配置。

检查并重载：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

### 9.1 使用 HTTPS（推荐）

当前项目会传输访问密钥、用户密码、AD/SMTP 密码和重置令牌，正式环境必须使用 HTTPS。

证书可以用 certbot 申请：

```bash
sudo certbot --nginx -d your-domain.com
```

也可以使用商业证书或内部 CA。`certbot --nginx` 会自动写入 443 配置；如果希望手动维护或使用已有证书，按下面的配置替换域名和证书路径。

### 9.2 HTTPS Nginx 配置示例

将 `your-domain.com` 替换成实际域名，证书路径按 certbot 输出调整：

```nginx
server {
    listen 80;
    server_name your-domain.com;

    # 正式环境强制跳转 HTTPS
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name your-domain.com;

    ssl_certificate     /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_session_cache   shared:SSL:10m;
    ssl_session_timeout 10m;

    # 站点图标/背景图上传上限为 8 MB，预留余量
    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header Connection "";
        proxy_connect_timeout 60s;
        proxy_send_timeout 120s;
        proxy_read_timeout 120s;
    }
}
```

说明：

- `X-Forwarded-Proto $scheme` 在 Nginx 终止 HTTPS 时会传 `https`，应用据此设置 Secure Cookie。
- 开发环境直连 `http://localhost:3000` 时没有该请求头，应用不会设置 Secure，HTTP 登录正常。
- 生产 HTTPS 必须保留该请求头：缺失时 Cookie 仍可用但不会标记 Secure；若实际是 HTTP 却传 `https`，浏览器会拒收 Secure Cookie，导致登录后仍回到登录页。
- `proxy_read_timeout` / `proxy_send_timeout` 建议不低于 120 秒，避免 AD 连接测试在慢域控上被 Nginx 提前断开。
- 证书路径以 certbot 实际输出为准；使用商业证书或内部 CA 时替换为对应 PEM 路径。
- 如果 Nginx 前面还有一层 HTTPS 负载均衡，不要直接用 `$scheme` 覆盖协议，应改为：
  ```nginx
  proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;
  ```
  并按负载均衡网段配置 `real_ip`，否则客户端 IP 会变成负载均衡地址。

检查并重载：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

确认 HTTPS 稳定后，可按需增加 HSTS：

```nginx
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
```

## 10. 防火墙与端口

如果启用了防火墙，放行 HTTP/HTTPS：

```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
```

不建议直接暴露 3000 端口到公网；应用端口只监听本机或内网，由 Nginx 统一入口。

## 11. 首次登录后的检查

- 确认 `SSP_ADMIN_KEY`、`SSP_SECRET_KEY` 已设置为随机值，且未出现在前端、日志或仓库中。
- 在 `/admin` 完成 AD 目录配置，执行连接测试；确认使用 LDAPS 636 或 StartTLS 389。
- 配置 SMTP 并发送测试邮件。
- 设置密码规则、限流与审计、站点名称、图标与背景。
- 用测试用户完成一次改密和一次邮件重置。
- 检查 `/data/ssp-ldap/data` 的权限和磁盘空间。
- 配置 `ssp.db` 与 `SSP_SECRET_KEY` 的备份。
- 生产环境启用 HTTPS；`/admin` 可在 Nginx 层追加 IP 白名单。

## 12. 备份

SQLite 文件是唯一的数据源，备份时必须覆盖配置、审计和品牌资源。

停止应用后复制：

```bash
sudo systemctl stop ssp-ldap

mkdir -p /data/backup
cp /data/ssp-ldap/data/ssp.db /data/backup/ssp-$(date +%F).db
[ -f /data/ssp-ldap/data/ssp.db-wal ] && cp /data/ssp-ldap/data/ssp.db-wal /data/backup/ssp-$(date +%F).db-wal
[ -f /data/ssp-ldap/data/ssp.db-shm ] && cp /data/ssp-ldap/data/ssp.db-shm /data/backup/ssp-$(date +%F).db-shm

sudo systemctl start ssp-ldap
```

如果系统安装了 `sqlite3`，也可以在线备份：

```bash
sqlite3 /data/ssp-ldap/data/ssp.db ".backup '/data/backup/ssp-$(date +%F).db'"
```

`SSP_SECRET_KEY` 单独保存在密码管理器；仅备份数据库而丢失密钥时，AD/SMTP 密码无法解密。

建议将备份同步到另一台服务器或对象存储，并定期做恢复演练。

## 13. 升级

升级前先备份数据库和 `.env`：

```bash
cp /data/ssp-ldap/app/.env /data/ssp-ldap/app.env.bak
```

`update-ssp-ldap.sh` 通过安装目录下的 `VERSION` 文件（默认 `/data/ssp-ldap/VERSION`）判断当前版本，不会执行应用二进制或查询数据库。发布包内置 `app/VERSION`，脚本会自动回退读取并同步到安装目录。

### 13.1 使用在线更新脚本

从仓库获取 `scripts/update-ssp-ldap.sh` 与 `scripts/run-ssp-ldap.sh`，放到 `/data/ssp-ldap/` 或直接在仓库目录执行。

> 以下命令以仓库根目录为当前目录；若脚本已复制到安装目录，把 `scripts/` 替换为 `/data/ssp-ldap/`。

systemd 部署：

```bash
sudo SYSTEMD_SERVICE=ssp-ldap bash scripts/update-ssp-ldap.sh --check
sudo SYSTEMD_SERVICE=ssp-ldap bash scripts/update-ssp-ldap.sh
```

run 脚本部署：

```bash
sudo INSTALL_DIR=/data/ssp-ldap bash scripts/update-ssp-ldap.sh --check
sudo INSTALL_DIR=/data/ssp-ldap bash scripts/update-ssp-ldap.sh
```

脚本流程：

1. 读取 GitHub Release 列表并展示可安装版本；
2. 下载应用包、`db-init` 包与 `SHA256SUMS`；
3. 校验压缩包完整性；
4. 停止服务；
5. 保留现有 `.env`，替换 `app/` 与 `db-init/`；
6. 写回 `VERSION`，启动服务并做 30 次健康检查；
7. 健康检查失败时自动回滚到旧版本。

脚本只替换应用与初始化包，不执行数据库结构变更。若新版本包含不兼容的表结构变更，按 13.3 处理。

### 13.2 手动替换

```bash
sudo systemctl stop ssp-ldap

# 备份 .env
cp /data/ssp-ldap/app/.env /data/ssp-ldap/app.env.bak

# 下载并解压新版本到临时目录（arm64 使用 ssp-ldap-<新版本>-arm64.tar.gz）
mkdir -p /data/ssp-ldap/app-new
tar -xzf ssp-ldap-<新版本>.tar.gz -C /data/ssp-ldap/app-new --strip-components=1

# 替换应用文件，恢复 .env
rsync -a --delete /data/ssp-ldap/app-new/ /data/ssp-ldap/app/
cp /data/ssp-ldap/app.env.bak /data/ssp-ldap/app/.env

sudo systemctl start ssp-ldap
```

说明：

- `SSP_DB_PATH` 位于应用目录之外，升级不会影响 SQLite 数据。
- Release 包不包含 pnpm、Prisma CLI 与 `prisma/schema.prisma`，不要直接执行 `pnpm db:push`。
- 升级后检查 `/api/health` 返回 `{"status":"ok","dataDirWritable":true}`。

### 13.3 数据库结构变更

SSP LDAP 按当前 `prisma/schema.prisma` 初始化数据库。新版本包含不兼容的表或字段变更时：

1. 备份 `ssp.db` 与 `.env`；
2. 停止服务；
3. 将旧数据库移出数据目录（保留备份）；
4. 使用新版 `db-init` 重新初始化：

   ```bash
   DB_INIT_ENV=/data/ssp-ldap/app/.env \
     node /data/ssp-ldap/db-init/db-init.mjs
   ```

5. 启动服务，重新进入 `/admin` 填写 AD、SMTP、密码规则与站点信息。

重新初始化会清空配置、审计和品牌资源；操作前务必确认备份可用。

## 14. Docker 部署（可选）

如果服务器没有 Node.js，可使用 Docker Compose：

```bash
cd deploy
cp .env.example .env
# 填写 SSP_ADMIN_KEY / SSP_SECRET_KEY
docker compose up -d
```

`deploy/.env.example` 默认 `RUN_DB_INIT=true`，容器首次启动时执行 `/app/db-init.mjs` 建表；检测到 `ad_config` 表后跳过。初始化完成后可将 `RUN_DB_INIT` 改为 `false` 并重启。

数据目录：

```text
deploy/data/ssp.db
```

`deploy/data` 必须持久化并定期备份。

## 15. 常见问题

### 健康检查返回 503 / `dataDirWritable:false`

确认 `SSP_DB_PATH` 目录存在且运行用户可写：

```bash
sudo mkdir -p /data/ssp-ldap/data
sudo chown -R ssp-ldap:ssp-ldap /data/ssp-ldap/data
curl http://127.0.0.1:3000/api/health
```

### `db-init` 提示环境文件不存在

确认路径正确：

```bash
ls -l /data/ssp-ldap/app/.env
DB_INIT_ENV=/data/ssp-ldap/app/.env node /data/ssp-ldap/db-init/db-init.mjs
```

未设置 `DB_INIT_ENV` 时，脚本读取当前工作目录的 `.env`。

### Nginx 返回 502

检查应用状态与端口：

```bash
sudo systemctl status ssp-ldap
sudo journalctl -u ssp-ldap -n 100
curl http://127.0.0.1:3000/api/health
```

### Node.js 版本不满足

```bash
node -v
```

需要 22.13 及以上；低于该版本请升级，或改用 Docker 镜像。

### RHEL/CentOS 7 报 Prisma Query Engine 缺失

如果启动时报：

```text
Prisma Client could not locate the Query Engine for runtime "rhel-openssl-1.0.x"
```

说明发布包缺少 RHEL 引擎。当前项目已在 `prisma/schema.prisma` 声明：

```prisma
binaryTargets = ["native", "rhel-openssl-1.0.x"]
```

请使用包含该引擎的发布包；若自行构建，确认 `src/generated/prisma` 下存在：

```text
libquery_engine-rhel-openssl-1.0.x.so.node
```

CentOS 7 的 glibc 2.17 可能无法直接运行官方 Node.js 22 二进制。生产环境优先使用 Docker；裸机部署请使用兼容的 Node.js 构建，并先在目标机验证 `node -v`、`pnpm db:generate` 与 `db-init.mjs`。

### SQLite 报 `database is locked`

确认没有多个实例同时写同一个 `ssp.db`，并停止重复的 `node server.js` 或 `pnpm dev` 进程。SSP LDAP 按单实例设计，不支持多副本共享同一个 SQLite 文件。

### 忘记管理密钥

`SSP_ADMIN_KEY` 只保存在 `.env`。修改后重启应用，使用新密钥登录，旧管理会话自动失效。

### 丢失 `SSP_SECRET_KEY`

数据库中的 AD/SMTP 密码无法解密。恢复原密钥，或在 `/admin` 重新填写 AD 与 SMTP 密码。建议把密钥与数据库分开保管。
