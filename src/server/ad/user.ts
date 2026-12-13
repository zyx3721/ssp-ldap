import "server-only";

import { Filter, type Client } from "ldapts";

import type { AdConfig } from "@/server/config/schema";
import { AdError, mapAdError } from "@/server/ad/errors";

export type AdUser = {
  dn: string;
  login: string;
  mail: string | null;
  mails: string[];
  pwdLastSet: string;
  userAccountControl: number;
  lockoutTime: string;
  attributes: Record<string, string[]>;
};

export const USER_ATTRIBUTES = [
  "mail",
  "proxyAddresses",
  "pwdLastSet",
  "userAccountControl",
  "lockoutTime",
  "objectClass",
  "sAMAccountName",
  "displayName",
];

function toValues(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (Buffer.isBuffer(value)) return [value.toString("utf8")];
  if (Array.isArray(value)) {
    return value.flatMap((item) => {
      if (Buffer.isBuffer(item)) return [item.toString("utf8")];
      return [String(item)];
    });
  }
  return [String(value)];
}

function attribute(attributes: Record<string, string[]>, name: string): string[] {
  const key = Object.keys(attributes).find((item) => item.toLowerCase() === name.toLowerCase());
  return key ? attributes[key] : [];
}

export function buildUserFilter(config: AdConfig, login: string): string {
  if (!config.userFilter.includes("{login}")) {
    throw new AdError("unknown", "用户过滤器缺少 {login} 占位符，请检查管理后台配置");
  }
  return config.userFilter.replaceAll("{login}", Filter.escape(login));
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function allMails(config: AdConfig, attributes: Record<string, string[]>): string[] {
  const result: string[] = [];
  for (const name of config.mailAttributes) {
    const values = attribute(attributes, name);
    for (const raw of values) {
      const value = name.toLowerCase() === "proxyaddresses" ? raw.replace(/^smtp:/i, "") : raw;
      const trimmed = value.trim();
      if (trimmed && !result.includes(trimmed)) {
        result.push(trimmed);
      }
    }
  }
  return result;
}

export function firstMail(config: AdConfig, attributes: Record<string, string[]>): string | null {
  return allMails(config, attributes)[0] ?? null;
}

export async function findUserByLogin(
  client: Client,
  config: AdConfig,
  login: string,
): Promise<AdUser | null> {
  const filter = buildUserFilter(config, login);
  let entries;
  try {
    const result = await client.search(config.baseDN, {
      scope: "sub",
      filter,
      sizeLimit: 2,
      timeLimit: Math.max(1, Math.ceil(config.timeoutSeconds)),
      attributes: USER_ATTRIBUTES,
    });
    entries = result.searchEntries;
  } catch (error) {
    throw mapAdError(error);
  }

  if (entries.length === 0) return null;
  if (entries.length > 1) {
    throw new AdError("ambiguous", "AD 用户查询结果不唯一，请细化用户过滤器");
  }

  const entry = entries[0];
  const attributes: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(entry)) {
    if (key === "dn") continue;
    attributes[key] = toValues(value);
  }

  const pwdLastSet = attribute(attributes, "pwdLastSet")[0] ?? "0";
  const lockoutTime = attribute(attributes, "lockoutTime")[0] ?? "0";
  const userAccountControl = Number.parseInt(
    attribute(attributes, "userAccountControl")[0] ?? "0",
    10,
  );

  const mails = allMails(config, attributes);

  return {
    dn: entry.dn,
    login,
    mail: mails[0] ?? null,
    mails,
    pwdLastSet,
    userAccountControl: Number.isFinite(userAccountControl) ? userAccountControl : 0,
    lockoutTime,
    attributes,
  };
}
