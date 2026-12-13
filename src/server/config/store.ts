import "server-only";

import { decryptJson, encryptJson } from "@/server/auth/crypto";
import {
  adUrlSchema,
  configSchema,
  defaultConfig,
  isSectionName,
  parseSection,
  smtpSaveSchema,
  type Config,
  type SectionName,
} from "@/server/config/schema";
import { prisma } from "@/server/db/client";
import { Errors } from "@/server/http/errors";

export type Secrets = {
  adBindPassword?: string;
  smtpPassword?: string;
};

export type ConfigVersions = Record<SectionName, number>;

export type RuntimeConfig = {
  config: Config;
  secrets: Secrets;
  versions: ConfigVersions;
};

export type AdminConfigView = {
  config: Config;
  secretStatus: {
    adBindPassword: boolean;
    smtpPassword: boolean;
  };
  versions: ConfigVersions;
};

const CONFIG_ID = 1;

type SectionRow = {
  id: number;
  version: number;
  data: string;
  secret: string | null;
  updatedAt: Date;
};

type SectionDelegate = {
  findUnique(args: { where: { id: number } }): Promise<SectionRow | null>;
  create(args: {
    data: { id: number; version: number; data: string; secret?: string | null };
  }): Promise<SectionRow>;
  updateMany(args: {
    where: { id: number; version: number };
    data: { version: number; data: string; secret?: string | null };
  }): Promise<{ count: number }>;
};

type SectionRows = Record<SectionName, SectionRow>;

function sectionDelegate(section: SectionName): SectionDelegate {
  switch (section) {
    case "ad":
      return prisma.adConfig as unknown as SectionDelegate;
    case "smtp":
      return prisma.smtpConfig as unknown as SectionDelegate;
    case "password":
      return prisma.passwordConfig as unknown as SectionDelegate;
    case "reset":
      return prisma.resetConfig as unknown as SectionDelegate;
    case "security":
      return prisma.securityConfig as unknown as SectionDelegate;
    case "branding":
      return prisma.brandingConfig as unknown as SectionDelegate;
  }
}

async function loadSectionRow(section: SectionName): Promise<SectionRow> {
  const delegate = sectionDelegate(section);
  const existing = await delegate.findUnique({ where: { id: CONFIG_ID } });
  if (existing) return existing;

  const defaults = defaultConfig()[section];
  try {
    return await delegate.create({
      data: {
        id: CONFIG_ID,
        version: 1,
        data: JSON.stringify(defaults),
      },
    });
  } catch {
    // 并发首次初始化时另一请求已插入，直接读取既有记录。
    const row = await delegate.findUnique({ where: { id: CONFIG_ID } });
    if (row) return row;
    throw Errors.configInvalid(`配置分区 ${section} 初始化失败，请稍后重试`);
  }
}

async function loadRows(): Promise<SectionRows> {
  const [ad, smtp, password, reset, security, branding] = await Promise.all([
    loadSectionRow("ad"),
    loadSectionRow("smtp"),
    loadSectionRow("password"),
    loadSectionRow("reset"),
    loadSectionRow("security"),
    loadSectionRow("branding"),
  ]);
  return { ad, smtp, password, reset, security, branding };
}

function parseJson(value: string, section: SectionName): unknown {
  try {
    return JSON.parse(value);
  } catch {
    throw Errors.configInvalid(`配置分区 ${section} 数据损坏，请在管理后台重新保存`);
  }
}

function rowsToConfig(rows: SectionRows): Config {
  return configSchema.parse({
    ad: parseJson(rows.ad.data, "ad"),
    smtp: parseJson(rows.smtp.data, "smtp"),
    password: parseJson(rows.password.data, "password"),
    reset: parseJson(rows.reset.data, "reset"),
    security: parseJson(rows.security.data, "security"),
    branding: parseJson(rows.branding.data, "branding"),
  });
}

function rowsToVersions(rows: SectionRows): ConfigVersions {
  return {
    ad: rows.ad.version,
    smtp: rows.smtp.version,
    password: rows.password.version,
    reset: rows.reset.version,
    security: rows.security.version,
    branding: rows.branding.version,
  };
}

function decryptSecret(encrypted: string | null | undefined, label: string): string | undefined {
  if (!encrypted) return undefined;
  try {
    const decoded = decryptJson<unknown>(encrypted, "ssp-ldap/config");
    return typeof decoded === "string" ? decoded : undefined;
  } catch (error) {
    // 根密钥变更或密文损坏时按“未配置”处理，让管理员能登录后台重新录入。
    console.error(`[config] 读取 ${label} 失败，按未配置处理`, error);
    return undefined;
  }
}

export async function getConfig(): Promise<Config> {
  const rows = await loadRows();
  return rowsToConfig(rows);
}

export async function getRuntimeConfig(): Promise<RuntimeConfig> {
  const rows = await loadRows();
  return {
    config: rowsToConfig(rows),
    secrets: {
      adBindPassword: decryptSecret(rows.ad.secret, "AD 绑定密码"),
      smtpPassword: decryptSecret(rows.smtp.secret, "SMTP 密码"),
    },
    versions: rowsToVersions(rows),
  };
}

export async function getAdminConfigView(): Promise<AdminConfigView> {
  const { config, secrets, versions } = await getRuntimeConfig();
  return {
    config,
    secretStatus: {
      adBindPassword: Boolean(secrets.adBindPassword),
      smtpPassword: Boolean(secrets.smtpPassword),
    },
    versions,
  };
}

function extractSecret(
  input: Record<string, unknown>,
  field: string,
): { value: string | null | undefined; rest: Record<string, unknown> } {
  const rest = { ...input };
  const raw = rest[field];
  delete rest[field];

  if (raw === undefined) return { value: undefined, rest };
  if (raw === null) return { value: null, rest };
  if (typeof raw !== "string") {
    throw Errors.badRequest(`${field} 必须是字符串`);
  }
  const value = raw.trim();
  return { value: value === "" ? undefined : value, rest };
}

export async function saveSection(
  section: SectionName,
  input: Record<string, unknown>,
  expectedVersion?: number,
): Promise<{ version: number }> {
  if (!isSectionName(section)) {
    throw Errors.badRequest("未知配置分区");
  }

  const row = await loadSectionRow(section);
  const currentSection = parseSection(section, parseJson(row.data, section)) as Record<
    string,
    unknown
  >;

  if (expectedVersion !== undefined && expectedVersion !== row.version) {
    throw Errors.conflict("配置已被其他会话修改，请刷新后重试");
  }

  const secretField =
    section === "ad" ? "bindPassword" : section === "smtp" ? "authPassword" : null;
  let nextSecret: string | null | undefined;

  let sectionInput = input;
  if (secretField) {
    const extracted = extractSecret(input, secretField);
    sectionInput = extracted.rest;
    if (extracted.value !== undefined) {
      nextSecret =
        extracted.value === null ? null : encryptJson(extracted.value, "ssp-ldap/config");
    }
  }

  const mergedSection = parseSection(section, {
    ...currentSection,
    ...sectionInput,
  });

  if (section === "ad") {
    const parsedUrl = adUrlSchema.safeParse((mergedSection as { url: string }).url);
    if (!parsedUrl.success) {
      throw Errors.badRequest(parsedUrl.error.issues[0]?.message ?? "LDAP 地址不能为空");
    }
  }

  if (section === "password") {
    const policy = mergedSection as { minLength: number; maxLength: number };
    if (policy.maxLength > 0 && policy.minLength > policy.maxLength) {
      throw Errors.badRequest("最小长度不能大于最大长度");
    }
  }

  if (section === "smtp") {
    smtpSaveSchema.parse(mergedSection);
  }

  const nextVersion = row.version + 1;
  const updated = await sectionDelegate(section).updateMany({
    where: { id: CONFIG_ID, version: row.version },
    data: {
      version: nextVersion,
      data: JSON.stringify(mergedSection),
      ...(nextSecret !== undefined ? { secret: nextSecret } : {}),
    },
  });

  if (updated.count === 0) {
    throw Errors.conflict("配置已被其他会话修改，请刷新后重试");
  }

  return { version: nextVersion };
}

export function isAdConfigured(config: Config, secrets: Secrets): boolean {
  return Boolean(
    config.ad.url.trim() &&
    config.ad.baseDN.trim() &&
    config.ad.bindDN.trim() &&
    secrets.adBindPassword &&
    config.ad.userFilter.includes("{login}"),
  );
}

export function isSmtpConfigured(config: Config, secrets: Secrets): boolean {
  return Boolean(
    config.smtp.host.trim() &&
    config.smtp.fromEmail.trim() &&
    (!config.smtp.authUser.trim() || secrets.smtpPassword),
  );
}

/** 兼容旧测试与外部调用的缓存复位入口；SQLite 存储不保留进程内配置缓存。 */
export function resetConfigCache(): void {
  // no-op
}
