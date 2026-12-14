<div align="center">

<h1>SSP LDAP</h1>

<p><b>Self-service password management for Active Directory</b> — change · reset · audit</p>

<p><a href="README.md">简体中文</a> · <b>English</b></p>

Self-service password management for on-premises Active Directory. Users change their own password or reset a forgotten one through a one-time email link; AD, mail and password recovery, password policy, rate limits and audit, and branding are managed in `/admin`.

<p>
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-16-000000?logo=next.js&logoColor=white&labelColor=1f2937" alt="Next.js 16"></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white&labelColor=1f2937" alt="React 19"></a>
  <a href="https://www.prisma.io/"><img src="https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white&labelColor=1f2937" alt="Prisma 6"></a>
  <a href="https://www.sqlite.org/"><img src="https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white&labelColor=1f2937" alt="SQLite"></a>
  <a href="deploy/"><img src="https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white&labelColor=1f2937" alt="Docker"></a>
</p>

<p>
  <b><a href="#preview">Preview</a></b> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#tech-stack">Tech stack</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#deployment">Deployment</a> ·
  <a href="#permissions">Permissions</a> ·
  <a href="#data-and-security">Security</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="#repository-layout">Repository layout</a>
</p>

</div>

---

SSP LDAP targets an internal Active Directory and keeps password changes and recovery inside infrastructure you control. AD is the source of truth for users, passwords and account state; the application stores only configuration, audit records and branding assets in SQLite, with no local user table.

## Preview

The sections below describe the main pages and capabilities.

### User pages

![User pages](.github/images/user-page.png)

- **Change password**: login, old password and new password, with live password-rule and zxcvbn strength feedback.
- **Request reset**: login and email address; sends a one-time reset link.
- **Set new password**: validates the token and writes the new password to AD.

### Admin console

![Admin console](.github/images/admin-overview.png)

- **Overview**: AD, SMTP, reset readiness and recent audit entries.
- **AD directory**: domain controller, base DN, filter, service account, CA certificate and write identity; optional legacy TLS (TLS 1.0/1.1, off by default).
- **Mail & password recovery**: SMTP, sender, public base URL, templates, recovery toggle and token TTL.
- **Password policy**: length, character classes, forbidden characters/words and optional zxcvbn pre-checks.
- **Rate limits & audit**: change/reset/admin-login limits and audit retention; expired entries are cleaned hourly by an in-app scheduler and immediately after a changed retention is saved.
- **Branding**: site name, icon, background opacity and footer; selected images are previewed locally and uploaded only on save.
- **Audit**: search, action/result/time filters, pagination, XLSX/XLS/CSV/TXT export and filtered clearing; config saves record the changed field names.

## What it does

SSP LDAP focuses on two workflows:

1. **Change password**: the user knows the old password, binds with their own AD account and writes a new password.
2. **Forgot-password reset**: the user does not know the old password; a one-time link is sent to the email address registered in AD and a dedicated service account performs the reset.

It does not include CAPTCHA, SMS, security questions, SSH keys, custom password fields, self-registration or a public REST API.

The difference between scripts/manual work and SSP LDAP:

| Scenario           | Manual / scripts                  | With SSP LDAP                                        |
| ------------------ | --------------------------------- | ---------------------------------------------------- |
| Change entry point | RDP, CLI or an admin doing it     | Browser self-service                                 |
| Password policy    | Verbal rules or scattered scripts | One admin configuration, pre-checked on both sides   |
| Forgotten password | Manual admin reset                | One-time email link that expires with `pwdLastSet`   |
| Audit trail        | Spread across system logs         | Unified audit, filters, export and cleanup           |
| AD permissions     | A shared high-privilege account   | Dedicated service account with delegated permissions |
| Config and secrets | Config files or scripts           | SQLite config with AES-256-GCM encrypted secrets     |

## How it works

```text
                    Browser
                      │ HTTPS
                      ▼
            ┌────────────────────────┐
            │  Nginx / reverse proxy │
            │  Next.js 16 App Router │
            │  Pages + Route Handlers│
            └───────────┬────────────┘
                        │
          ┌─────────────┼─────────────┐
          ▼             ▼             ▼
    AD adapter      SMTP adapter    Prisma
    LDAPS/StartTLS  SMTP/TLS        SQLite
          │             │             │
          ▼             ▼             ▼
  Active Directory  Mail server   data/ssp.db
```

- **Request path** — pages and APIs are handled by Next.js Route Handlers; password changes, resets, audit and configuration reads/writes live in `src/server/services/` and the corresponding adapters.
- **Data sources** — Active Directory holds users, passwords, email addresses and account state; SQLite holds application configuration, audit logs and branding assets.
- **Sensitive configuration** — AD bind passwords and SMTP passwords are encrypted with an AES-256-GCM key derived from `SSP_SECRET_KEY`; APIs only report whether a secret is configured.
- **External services** — AD and SMTP are required at runtime; after configuration, use the admin console to test the AD connection and send a test email.

### Change password

1. The service account looks up the user DN, email and `pwdLastSet`.
2. A separate connection binds with the user DN and old password to verify it.
3. After the local password policy pre-check passes, `unicodePwd` is updated by deleting the old value and adding the new one.
4. Optionally clear `lockoutTime`, send a notification email and write an audit entry.

### Forgot-password reset

1. The service account finds the user and AD email, then creates an AES-256-GCM encrypted stateless token.
2. The token carries the login, expiry and the `pwdLastSet` value at issuance; the clickable link is sent by SMTP.
3. On submission, the current AD `pwdLastSet` is re-read; a mismatch invalidates the link.
4. The service account replaces `unicodePwd`; the changed `pwdLastSet` makes the same token unusable.

Password writes require LDAPS or StartTLS. AD rejects `unicodePwd` changes over an unencrypted connection.

## Tech stack

| Area          | Choice                             | Notes                                                        |
| ------------- | ---------------------------------- | ------------------------------------------------------------ |
| Runtime       | Node.js 22.13+ / TypeScript        | Aligned with the pnpm toolchain                              |
| Framework     | Next.js 16 App Router              | Pages and APIs in one app; standalone deployment             |
| UI            | React 19 + Tailwind CSS 4 + Lucide | In-project Toast, Tooltip, Modal, pagination and date picker |
| AD            | `ldapts` 9                         | LDAPS/StartTLS, bind/search/modify, `unicodePwd`             |
| Mail          | Nodemailer 10                      | SMTP/TLS and test delivery                                   |
| Validation    | zod                                | Request bodies and config section schemas                    |
| Session       | jose                               | HttpOnly admin JWT                                           |
| Crypto        | Node `crypto`                      | AES-256-GCM for config secrets and reset tokens              |
| Data          | Prisma 6 + SQLite                  | Config, audit and branding assets                            |
| Data fetching | SWR                                | Admin audit pagination and filters                           |
| Testing       | Vitest                             | Unit tests; AD integration needs a real test domain          |

## Quick start

### Prerequisites

- Node.js 22.13+
- pnpm 12+
- A reachable AD domain controller (LDAPS 636 recommended)
- An SMTP server

### Install and run

```bash
pnpm install

cp .env.example .env
# generate two random keys and put them into .env
openssl rand -base64 32
openssl rand -base64 32

pnpm db:setup   # first deploy: create the database, generate Prisma Client and apply the schema
pnpm dev
```

Open:

- User page: <http://localhost:3000/>
- Admin console: <http://localhost:3000/admin>

> Run `pnpm db:setup` once when the database is not initialized: it creates the data directory, generates Prisma Client and applies the schema. Later `pnpm dev` / `pnpm build` regenerate Prisma Client when it is missing or `prisma/schema.prisma` is newer, but they do not apply the schema.
>
> Difference: `pnpm db:generate` only generates Prisma Client; `pnpm db:setup` is the full initialization, including the data directory, client and schema.
>
> `pnpm db:reset --yes` clears all data; only run it when a fresh initialization is intended.

### First-time configuration

1. AD directory: domain controller, base DN, user filter, service account and CA certificate.
2. Mail & password recovery: SMTP, sender and public base URL; enable recovery and set the token TTL as needed.
3. Password policy: local pre-check rules.
4. Rate limits & audit: change/reset/admin-login limits and audit settings.
5. Branding: site name, icon, background opacity and footer.
6. Run the AD connection test and send a test email.
7. Verify one password change and one email reset with test users.

### Development and cleanup scripts

```bash
pnpm lint            # ESLint
pnpm exec tsc --noEmit # TypeScript type check
pnpm format:check    # Prettier
pnpm build           # production build
pnpm db:init         # create the data directory and SQLite file
pnpm db:generate     # generate Prisma Client
pnpm db:push         # apply the SQLite schema
pnpm db:reset --yes  # clear and recreate the database
pnpm db:studio       # Prisma Studio
```

Audit entries are cleaned automatically by an in-app scheduler using the retention configured in the admin console: once on startup, then hourly; saving a changed retention also cleans immediately.

Windows cleanup:

```powershell
# preview only, no deletion
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-ssp-ldap.ps1 -DryRun

# interactively clean .next, tsconfig.tsbuildinfo, Prisma Client and node_modules
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-ssp-ldap.ps1

# keep dependencies; clean caches and Prisma Client only
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-ssp-ldap.ps1 -SkipNodeModules

# keep Prisma Client
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/clean-ssp-ldap.ps1 -SkipGenerated
```

You can also double-click `scripts/clean-ssp-ldap.bat`. The scripts never delete `data/`, `.env`, the SQLite database or application source code. See [`scripts/README.md`](scripts/README.md) for the full reference.

### Environment variables

| Variable                 | Required | Description                                                                        |
| ------------------------ | -------- | ---------------------------------------------------------------------------------- |
| `SSP_ADMIN_KEY`          | Yes      | Admin access key, at least 8 characters; 32 random characters recommended          |
| `SSP_SECRET_KEY`         | Yes      | Root key for config encryption, reset tokens and admin JWT; at least 16 characters |
| `SSP_DB_PATH`            | No       | SQLite file path; defaults to `./data/ssp.db`                                      |
| `SESSION_TTL_HOURS`      | No       | Admin idle timeout in hours; decimals supported; defaults to 12                    |
| `SSP_CONTEXT_PATH`       | No       | Admin path; defaults to `/admin`; multi-segment paths supported, trailing `/` is removed |
| `SSP_ADMIN_ENTRY_PUBLIC` | No       | Show the admin entry on public pages when `true` (case-insensitive); defaults to `false` |
| `RUN_DB_INIT`            | No       | Docker Compose only; set to `true` to create tables on first startup               |

The database location is controlled by `SSP_DB_PATH` and defaults to `./data/ssp.db`; Prisma's connection URL is derived internally from `SSP_DB_PATH`.

The admin console uses `/admin` by default. After setting `SSP_CONTEXT_PATH` (for example `/admin/admin`), use the new path; the default `/admin` returns 404. The value must start with `/` and contain at least one more character; configuring only `/` prevents the server from starting.

The admin entry in the top-right corner of public pages is hidden by default; set `SSP_ADMIN_ENTRY_PUBLIC=true` to show it. All other business settings live in the admin console; no environment file is required for AD, SMTP or password rules.

## Deployment

Two paths only: **Docker Compose** (recommended) and the **release archive**. The complete Linux server guide (release archive + systemd + Nginx + online updates) is in [docs/Linux部署指南.md](docs/Linux部署指南.md). For running from source, see the development section above.

### Option 1: Docker Compose deployment

`deploy/docker-compose.yml` starts ssp-ldap and stores the database in `deploy/data`. First deployment:

```bash
cp deploy/.env.example deploy/.env
# edit .env and set SSP_ADMIN_KEY / SSP_SECRET_KEY
docker compose -f deploy/docker-compose.yml up -d
```

Initialize once when the database is empty (create the database and apply the schema):

```bash
docker compose -f deploy/docker-compose.yml exec ssp-ldap node /app/db-init.mjs
```

Alternatively, set `RUN_DB_INIT=true` in `.env` to initialize automatically on the first container start; remove the variable and restart afterwards. Repeated runs are idempotent and skip an existing database.

- The app listens on 3000; `deploy/data` is mounted at `/app/data`.
- SQLite lives at `/app/data/ssp.db`.
- No separate database container is required.

Service management:

```bash
docker compose -f deploy/docker-compose.yml ps
docker compose -f deploy/docker-compose.yml logs -f ssp-ldap
docker compose -f deploy/docker-compose.yml restart ssp-ldap
docker compose -f deploy/docker-compose.yml down
```

Upgrade to a new image:

```bash
docker compose -f deploy/docker-compose.yml pull
docker compose -f deploy/docker-compose.yml up -d
```

For a domain, use `deploy/nginx.conf` as the HTTP reverse proxy to `127.0.0.1:3000`; see [section 9.1 of the Linux deployment guide](docs/Linux部署指南.md#91-使用-https推荐) for HTTPS certificates and port 443.

### Option 2: Release archive deployment

Download the archives from [GitHub Releases](https://github.com/zyx3721/ssp-ldap/releases):

| File                                | Purpose                                             |
| ----------------------------------- | --------------------------------------------------- |
| `ssp-ldap-<version>.tar.gz`         | x86_64 standalone application; run after unpacking  |
| `ssp-ldap-<version>-arm64.tar.gz`   | arm64 standalone application; run after unpacking   |
| `ssp-ldap-db-init-<version>.tar.gz` | database init bundle; run once on first deploy      |
| `SHA256SUMS`                        | checksums                                           |

**1. Verify the download**

```bash
VERSION=1.0.4
mkdir -p /data/ssp-ldap && cd /data/ssp-ldap
case "$(uname -m)" in
  aarch64|arm64) APP_PKG="ssp-ldap-${VERSION}-arm64.tar.gz" ;;
  *) APP_PKG="ssp-ldap-${VERSION}.tar.gz" ;;
esac
grep -E " (${APP_PKG}|ssp-ldap-db-init-${VERSION}\.tar\.gz)$" SHA256SUMS | sha256sum -c -
```

**2. Unpack**

```bash
mkdir -p app db-init
case "$(uname -m)" in
  aarch64|arm64) APP_PKG="ssp-ldap-${VERSION}-arm64.tar.gz" ;;
  *) APP_PKG="ssp-ldap-${VERSION}.tar.gz" ;;
esac
tar -xzf "$APP_PKG" -C app --strip-components=1
tar -xzf ssp-ldap-db-init-${VERSION}.tar.gz -C db-init --strip-components=1
```

Directory structure:

```text
/data/ssp-ldap/
├── app/
│   ├── server.js              # standalone entry
│   ├── node_modules/          # bundled runtime dependencies
│   ├── .next/                 # server output and static assets
│   ├── public/
│   ├── src/generated/prisma/  # Prisma Client and query engine
│   └── VERSION
└── db-init/
    ├── db-init.mjs
    ├── schema.sql
    └── .env.example
```

**3. Configure**

```bash
cd /data/ssp-ldap/app
cp .env.example .env
vim .env   # at least set SSP_ADMIN_KEY / SSP_SECRET_KEY
```

**4. Initialize the database once**

The init script can reuse the application's `.env`:

```bash
DB_INIT_ENV=/data/ssp-ldap/app/.env node /data/ssp-ldap/db-init/db-init.mjs
```

The script creates the SQLite file and applies `schema.sql`; it skips initialization when `ad_config` exists, so it can be run repeatedly. A relative `SSP_DB_PATH` is resolved against the directory of that `.env`.

**5. Start**

```bash
cd /data/ssp-ldap/app
HOSTNAME=0.0.0.0 PORT=3000 node server.js
```

For a long-running service, use systemd:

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

**6. Access**

Console `http://server-address:3000`, health check `GET /api/health`. For a domain, use `deploy/nginx.conf` as the HTTP reverse proxy; see [section 9.1 of the Linux deployment guide](docs/Linux部署指南.md#91-使用-https推荐) for HTTPS.

### Online updates

For release-archive deployments, use [`scripts/update-ssp-ldap.sh`](scripts/update-ssp-ldap.sh): it reads GitHub Releases, downloads and verifies the packages, replaces `app`/`db-init`, keeps `.env`, restarts the service and runs a health check, with automatic rollback on failure. Use `SYSTEMD_SERVICE=ssp-ldap` for systemd deployments or `INSTALL_DIR=/data/ssp-ldap` for run-script deployments. See [docs/Linux部署指南.md](docs/Linux部署指南.md) for the complete procedure.

## Permissions

AD writes use two different paths:

| Path                  | Knows old password | Bind identity          | Write identity                        | AD permissions                                                     |
| --------------------- | ------------------ | ---------------------- | ------------------------------------- | ------------------------------------------------------------------ |
| Change password       | Yes                | User DN + old password | User (recommended) or service account | User can change own password; service account needs Reset Password |
| Forgot-password reset | No                 | Cannot bind as user    | Service account                       | Reset Password on the target OU                                    |

Reset requires a dedicated service account. Do not use Domain Admin; delegate the minimum permissions.

### 1. LDAPS

AD does not allow `unicodePwd` changes over an unencrypted connection. Configure LDAPS 636 (recommended), or verify that StartTLS 389 works in the target domain.

- Internal CA: paste the root/intermediate certificate PEM into the admin console.
- Self-signed certificate: paste the domain controller certificate PEM; disabling certificate verification is not recommended.
- Load balancer: LDAPS requires Layer 4 passthrough and the certificate SAN must match the hostname used by the app.

### 2. Service account permissions

Forgot-password reset requires a dedicated AD service account. Do not use Domain Admin; delegate the minimum permissions:

- Read `mail`, `proxyAddresses`, `pwdLastSet`, `userAccountControl`, `lockoutTime` and `objectClass`;
- Delegate **Reset Password** (write `unicodePwd`) on the target OU;
- "Unlock after change/reset" is enabled by default: write `lockoutTime`;
- If "require password change at next logon after reset" is enabled: write `pwdLastSet`.

Password change uses the service account (administrative reset semantics) by default. Switch to "the user" in the admin console if ordinary users should write through their own AD connection. "Allow expired-password changes" is enabled by default, covering first-login password changes and expired-password scenarios.

### 3. User filter

The filter must contain `{login}`, for example:

```text
(&(objectClass=user)(sAMAccountName={login}))
```

The login is escaped according to RFC 4515 instead of being concatenated directly.

## Data and security

### Data files

```text
data/
└── ssp.db     # SQLite: config, encrypted AD/SMTP passwords, audit, branding assets
```

- `data/` must be on a persistent volume; a rebuilt container must not lose it.
- For backups, stop the app first (or use SQLite online backup), then copy `ssp.db` and any `ssp.db-wal` / `ssp.db-shm` files.
- Keep `SSP_SECRET_KEY` in a password manager. If lost, the encrypted `secrets` column cannot be decrypted; re-enter AD/SMTP passwords in the admin console.

### Security measures

- The admin key exists only in the environment; the server compares SHA-256 digests with `timingSafeEqual` and never logs or returns the key.
- The admin session is an HttpOnly JWT that expires after `SESSION_TTL_HOURS` without user activity (12 hours by default; decimals supported). User activity renews it with throttling, and the cookie is retained for at least 30 days so an expired session can be identified and the user prompted to sign in again. Under HTTPS the cookie is marked Secure based on `X-Forwarded-Proto`. Restart the app after changing `SESSION_TTL_HOURS`; changing `SSP_ADMIN_KEY` invalidates old sessions.
- Reset tokens are AES-256-GCM encrypted and bound to the `pwdLastSet` value at issuance; a successful reset changes `pwdLastSet`, making the token one-time.
- Reset requests return a uniform response by default to reduce account enumeration.
- Admin login reports "访问密钥不正确" before the limit is reached; after that it shows "尝试过于频繁，请于 xx 分钟后重试" with a countdown.
- Rate limiting uses an in-process fixed window and is single-instance only; counters reset on restart.
- Legacy TLS compatibility is off by default; enable it only for domain controllers that cannot enable TLS 1.2, as it lowers connection security.
- Audit entries never contain passwords, tokens, keys or full reset links. AD/SMTP passwords are stored only as ciphertext in SQLite.
- Use HTTPS in production; optionally add an `/admin` IP allowlist at the Nginx layer.

## API

Except for the public password change, reset request, reset confirmation, health check, branding asset and admin login endpoints, all APIs require an admin session cookie. Main groups:

- `/api/password/*`: change password, request email reset and confirm reset (public, with Origin checks and rate limiting)
- `/api/admin/session`: admin login and logout (login uses `SSP_ADMIN_KEY`; logout uses the admin session)
- `/api/admin/session/refresh`: renew the admin session on activity (`POST`, requires a valid admin session)
- `/api/admin/config`, `/api/admin/config/:section`: read config, secret-status flags and per-section `versions`; save a config section (`ad` / `smtp` / `password` / `reset` / `security` / `branding`) with that section's version
- `/api/admin/ad/test`, `/api/admin/mail/test`: test AD connection/user lookup and send a test email
- `/api/admin/branding/asset`: upload site icon/background on save (icon ≤ 2 MB, background ≤ 8 MB); `DELETE` cleans up uploaded assets not committed to config after a failed save
- `/api/admin/audit`, `/api/admin/audit/export`: audit pagination, search, action/result/time filters and filtered clearing; export XLSX/XLS/CSV/TXT with up to 10000 rows
- `/api/branding/asset/:file`: read site icon/background (public, long-lived cache and `nosniff`)
- `GET /api/health`: health check and data-directory writability (public)

Most JSON APIs return `{ ok: true, data }` or `{ ok: false, error: { code, message, reason? } }`; `GET /api/health` returns `{ status, dataDirWritable }`, `GET /api/branding/asset/:file` returns image bytes, and `GET /api/admin/audit/export` returns a file stream.

## Database

- Single source of truth: `prisma/schema.prisma`.
- Config tables: `ad_config`, `smtp_config`, `password_config`, `reset_config`, `security_config`, `branding_config`; each admin page has one single-row table with its own `version`. `data` stores that section as JSON, and AD/SMTP passwords are AES-256-GCM ciphertext in `secret`.
- Other tables: `audit_log`, `branding_asset`.
- Development: `pnpm db:push` applies the schema.
- Containers and offline bundles: Docker/CI generate `schema.sql` with `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script`; the bundled `db-init.mjs` executes it on first startup.
- `schema.sql` is **derived SQL**; the source of truth remains `prisma/schema.prisma` and it is not committed. Rebuild the image or release bundle after schema changes.
- The database is initialized from the current `prisma/schema.prisma`; run `pnpm db:setup` or `db-init` on first deployment or when rebuilding the database.

## FAQ

### How is `schema.sql` generated?

Docker builds and CI run:

```bash
pnpm exec prisma migrate diff \
  --from-empty \
  --to-schema-datamodel prisma/schema.prisma \
  --script > schema.sql
```

The result sits next to the bundled `db-init.mjs`: `/app/schema.sql` in the image, or inside the db-init archive. `schema.sql` is not committed; rebuild after changing `prisma/schema.prisma`.

### Prisma Query Engine is missing at startup

Check that `src/generated/prisma` contains `libquery_engine-rhel-openssl-1.0.x.so.node` (CentOS 7) or the engine for the target platform. Re-run `pnpm build` and repackage. If a dev server is locking the engine file, stop it before running `pnpm db:generate`.

### `pnpm dev` reports a locked engine after a schema change

On Windows the dev server locks the native query engine. Stop `pnpm dev`, then run `pnpm db:generate` or restart. `scripts/ensure-prisma.mjs` regenerates only when the client is missing or the schema is newer.

### How do I reuse the application's `.env` for database initialization?

Run from the release directory:

```bash
DB_INIT_ENV=$PWD/.env node ../db-init/db-init.mjs
```

A relative `SSP_DB_PATH` is resolved against the directory of that `.env`. Without `DB_INIT_ENV`, `db-init.mjs` reads `.env` from the current working directory.

### What if I forget the admin key?

`SSP_ADMIN_KEY` exists only in the environment. Change the variable and restart; log in with the new key. Existing admin sessions are invalidated.

### Can it run multiple replicas?

No. SQLite and the in-process rate limiter are designed for a single instance. Multiple replicas require shared database, rate-limit and token state.

## Repository layout

```text
ssp-ldap/
├── src/
│   ├── app/                      # pages and Route Handlers
│   ├── components/               # public / admin / ui
│   ├── lib/                      # client API, admin path, formatting, shared types
│   ├── proxy.ts                  # admin context-path rewrite and default path hiding
│   ├── instrumentation.ts        # startup env validation and cleanup scheduler
│   ├── server/
│   │   ├── ad/                   # LDAP connection, users, password writes, errors
│   │   ├── auth/                 # admin JWT, AES-GCM, reset tokens
│   │   ├── config/               # env, schema, SQLite config store
│   │   ├── db/                   # Prisma Client
│   │   ├── http/                 # responses, errors, origin, IP, rate limit
│   │   ├── mail/                 # SMTP and templates
│   │   ├── password/             # local password policy
│   │   └── services/             # change/reset/audit/export
│   └── generated/prisma/         # generated client; do not edit
├── prisma/schema.prisma          # single source of database schema
├── deploy/                       # Dockerfile, Compose, entrypoint, Nginx
├── scripts/
│   ├── with-db.mjs               # load env and run Prisma commands
│   ├── ensure-prisma.mjs         # generate Prisma Client when missing/stale
│   ├── init-sqlite.mjs           # create the data directory and SQLite file
│   ├── db-init.mjs               # first-start schema init (node:sqlite)
│   ├── reset-db.mjs              # drop and recreate the database
│   ├── prepare-standalone.mjs    # clean .env/data, repair deps and symlinks
│   ├── package-standalone.sh     # package x86_64/arm64 standalone release
│   ├── run-ssp-ldap.sh           # Linux standalone start/stop script
│   ├── update-ssp-ldap.sh        # Linux online update script
│   ├── lib/env.mjs               # load .env and resolve SSP_DB_PATH
│   ├── clean-ssp-ldap.ps1        # Windows cleanup script
│   └── clean-ssp-ldap.bat        # double-click launcher
├── data/ssp.db                   # runtime SQLite, gitignored, Docker volume
├── docs/                         # Linux deployment, operations and core logic notes
├── verchanglog/                  # release notes
├── .github/workflows/            # CI/CD
├── README.md                     # Chinese documentation
└── README.en.md                  # English
```

## Documentation

| Document                                        | Content                                                        |
| ----------------------------------------------- | -------------------------------------------------------------- |
| [Quick start](#quick-start)                     | Local install, database initialization and first configuration |
| [Deployment](#deployment)                       | Docker Compose, release archive and CentOS 7 compatibility     |
| [Linux deployment guide](docs/Linux部署指南.md) | Release archive, systemd, Nginx, backups, upgrades and updates |
| [Core feature logic](docs/核心功能逻辑说明.md) | Cross-module rules for config, password change/reset, rate limits, audit and deployment (Chinese) |
| [Permissions](#permissions)                     | AD write paths, LDAPS, service account and user filter         |
| [Data and security](#data-and-security)         | SQLite data files, key custody and security measures           |
| [scripts/README.md](scripts/README.md)          | Scripts, database init, run and online update scripts          |
| [Chinese README](README.md)                     | Chinese documentation                                          |

## Releases

| Version | Date | Notes |
| ------- | ---- | ----- |
| [v1.0.4](verchanglog/v1.0.4.md) | 2026-12-14 | Patch: public admin entry toggle, configurable admin context path |
| [v1.0.3](verchanglog/v1.0.3.md) | 2026-12-14 | Patch: single-line audit toolbar with horizontal scroll |
| [v1.0.2](verchanglog/v1.0.2.md) | 2026-12-14 | Patch: hide public admin entry, audit login tooltip |
| [v1.0.1](verchanglog/v1.0.1.md) | 2026-12-14 | Patch: single AD URL, async reset mail, overview hints |
| [v1.0.0](verchanglog/v1.0.0.md) | 2026-12-13 | Initial release: password change, email reset, audit and admin console |

## Acknowledgements

Thanks to the following open-source projects and communities:

- [Next.js](https://nextjs.org/) — React full-stack framework with App Router and server-side rendering
- [React](https://react.dev/) — user interface library
- [Tailwind CSS](https://tailwindcss.com/) — atomic CSS framework
- [Prisma](https://www.prisma.io/) — TypeScript ORM and database toolchain
- [SQLite](https://www.sqlite.org/) — embedded relational database
- [ldapts](https://github.com/ldapts/ldapts) — LDAP client for LDAPS/StartTLS, bind/search/modify and `unicodePwd` writes
- [Nodemailer](https://nodemailer.com/) — SMTP delivery and TLS
- [zod](https://zod.dev/) — TypeScript data validation
- [jose](https://github.com/panva/jose) — JWT signing and verification
- [SWR](https://swr.vercel.app/) — data fetching and caching
- [Lucide](https://lucide.dev/) — icon library
- [zxcvbn](https://github.com/dropbox/zxcvbn) — password strength estimation
- [clsx](https://github.com/lukeed/clsx) / [tailwind-merge](https://github.com/dcastil/tailwind-merge) — className composition and conflict resolution
- [Vitest](https://vitest.dev/) — unit testing framework
- [esbuild](https://esbuild.github.io/) — bundling and building
- [LTB Self Service Password](https://github.com/ltb-project/self-service-password) — behavioural design reference

## License

This project is released under the [MIT License](LICENSE). You are free to use, copy, modify, merge, publish, distribute, sublicense and sell copies, provided the copyright and permission notices are retained in all copies or substantial portions.

## Contact

- **Email**: 416685476@qq.com
- **GitHub Issues**: [zyx3721/ssp-ldap/issues](https://github.com/zyx3721/ssp-ldap/issues)
- **Project homepage**: [github.com/zyx3721/ssp-ldap](https://github.com/zyx3721/ssp-ldap)

---

**⭐ If this project helps you, please consider giving it a Star!**
