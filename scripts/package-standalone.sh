#!/usr/bin/env bash
# 打包当前 .next/standalone 为可迁移的 Linux 发布包。
# 用法：bash scripts/package-standalone.sh <版本> [产物后缀]
set -euo pipefail

VERSION="${1:?用法: bash scripts/package-standalone.sh <版本> [产物后缀]}"
ASSET_SUFFIX="${2:-}"

SERVER_JS="$(find .next/standalone -maxdepth 4 -name server.js -type f | head -1)"
if [[ -z "${SERVER_JS}" ]]; then
  echo "未找到 .next/standalone/server.js" >&2
  exit 1
fi

APP_ROOT="$(dirname "${SERVER_JS}")"
node scripts/prepare-standalone.mjs "${APP_ROOT}"

rm -rf release/ssp-ldap
mkdir -p release/ssp-ldap
cp "${APP_ROOT}/server.js" release/ssp-ldap/server.js
cp "${APP_ROOT}/package.json" release/ssp-ldap/package.json
cp -r "${APP_ROOT}/node_modules" release/ssp-ldap/node_modules
cp -r "${APP_ROOT}/.next" release/ssp-ldap/.next
rm -rf release/ssp-ldap/.next/static
cp -r .next/static release/ssp-ldap/.next/static
cp -r public release/ssp-ldap/public
mkdir -p release/ssp-ldap/src
rm -rf release/ssp-ldap/src/generated
cp -r src/generated release/ssp-ldap/src/generated

ENGINES="$(find release/ssp-ldap/src/generated/prisma -name 'libquery_engine-*.so.node' -print)"
if [[ -z "${ENGINES}" ]]; then
  echo "发布包缺少 Prisma 查询引擎" >&2
  exit 1
fi
echo "已包含 Prisma 查询引擎："
echo "${ENGINES}"

cp deploy/.env.example release/ssp-ldap/.env.example
printf '%s\n' "${VERSION}" > release/ssp-ldap/VERSION
cat > release/ssp-ldap/START.txt <<'EOF'
SSP LDAP standalone 发布包

1. 解压本压缩包。
2. 复制 .env.example 为 .env，填写 SSP_ADMIN_KEY / SSP_SECRET_KEY。
3. 首次部署：解压 ssp-ldap-db-init-<版本>.tar.gz，执行
   DB_INIT_ENV=$PWD/.env node ../db-init/db-init.mjs
4. 启动：node server.js
5. 访问 http://localhost:3000
6. VERSION 文件记录发布版本，请保留；在线更新脚本依赖它识别当前版本。

运行环境：Node.js 22.13+。
请使用与服务器 CPU 架构对应的发布包（x86_64 或 arm64）。
升级时替换应用包；数据库结构变更请清空数据库后使用新版 db-init 重新初始化。
EOF

ASSET="ssp-ldap-${VERSION}${ASSET_SUFFIX}.tar.gz"
tar -czf "${ASSET}" -C release ssp-ldap
echo "已生成 ${ASSET}"
