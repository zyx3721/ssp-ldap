import "server-only";

import type { Prisma } from "@/generated/prisma";

import { prisma } from "@/server/db/client";

export type AuditAction =
  | "password.change"
  | "password.reset_request"
  | "password.reset"
  | "admin.login"
  | "admin.logout"
  | "admin.config_save"
  | "admin.asset_upload"
  | "admin.ad_test"
  | "admin.mail_test"
  | "admin.audit.export"
  | "admin.audit.clear"
  | "admin.audit.cleanup";

export type AuditResult = "success" | "failure";

export type AuditEntry = {
  id: number;
  at: string;
  action: AuditAction;
  result: AuditResult;
  login: string | null;
  ip: string | null;
  userAgent: string | null;
  detail: string | null;
};

export type AuditInput = {
  action: AuditAction;
  result: AuditResult;
  login?: string;
  ip?: string;
  userAgent?: string;
  detail?: Record<string, unknown>;
};

export type AuditFilters = {
  action?: string;
  result?: string;
  q?: string;
  from?: Date;
  to?: Date;
};

export type AuditPage = {
  total: number;
  page: number;
  pageSize: number;
  rows: AuditEntry[];
};

let writeQueue: Promise<void> = Promise.resolve();

function serializeDetail(detail: Record<string, unknown> | undefined): string | null {
  if (!detail) return null;
  try {
    return JSON.stringify(detail);
  } catch (error) {
    console.error("[audit] 序列化审计详情失败", error);
    return null;
  }
}

async function insertAudit(input: AuditInput): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action: input.action,
      result: input.result,
      login: input.login ?? null,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
      detail: serializeDetail(input.detail),
    },
  });
}

/** 审计写入失败不影响主流程，只记录到服务端日志。 */
export function audit(input: AuditInput): Promise<void> {
  writeQueue = writeQueue
    .then(() => insertAudit(input))
    .catch((error) => {
      console.error("[audit] 写入审计日志失败", error);
    });
  return writeQueue;
}

export async function flushAuditQueue(): Promise<void> {
  await writeQueue;
}

function searchFields(term: string): Prisma.AuditLogWhereInput[] {
  return [
    { login: { contains: term } },
    { ip: { contains: term } },
    { userAgent: { contains: term } },
    { action: { contains: term } },
    { detail: { contains: term } },
  ];
}

/**
 * 详情按 JSON.stringify 存储，用户常按格式化 JSON 搜索。
 * 支持完整对象、省略外层 {} 的键值片段，以及 section: ad 这类简写。
 */
function parseJsonSearchObject(q: string): Record<string, unknown> | null {
  const candidates = q.startsWith("{") ? [q] : [q, `{${q}}`];
  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const entries = Object.entries(parsed);
        if (entries.length > 0) return parsed as Record<string, unknown>;
      }
    } catch {
      // 继续尝试下一种形式。
    }
  }

  const match = q.match(/^\s*['"]?([A-Za-z_][A-Za-z0-9_.-]*)['"]?\s*:\s*(.+?)\s*$/s);
  if (!match) return null;

  const rawValue = match[2];
  if (rawValue.startsWith("//")) return null;

  try {
    return { [match[1]]: JSON.parse(rawValue) };
  } catch {
    const unquoted =
      (rawValue.startsWith("'") && rawValue.endsWith("'")) ||
      (rawValue.startsWith('"') && rawValue.endsWith('"'))
        ? rawValue.slice(1, -1)
        : rawValue;
    return { [match[1]]: unquoted };
  }
}

function parseJsonSearchGroups(q: string): Prisma.AuditLogWhereInput[] | null {
  const parsed = parseJsonSearchObject(q);
  if (!parsed) return null;
  const entries = Object.entries(parsed);
  if (entries.length === 0) return null;

  return entries.map(([key, value]) => {
    const keyTerm = JSON.stringify(key);
    const valueTerm = JSON.stringify(value);
    const alternatives: Prisma.AuditLogWhereInput[] = [
      { detail: { contains: `${keyTerm}:${valueTerm}` } },
    ];

    if (value === null || typeof value !== "object") {
      alternatives.push({
        AND: [{ detail: { contains: keyTerm } }, { detail: { contains: valueTerm } }],
      });
    }

    return { OR: alternatives };
  });
}

function buildWhere(filters?: AuditFilters): Prisma.AuditLogWhereInput {
  const where: Prisma.AuditLogWhereInput = {};
  if (filters?.action) where.action = filters.action;
  if (filters?.result) where.result = filters.result;

  if (filters?.from || filters?.to) {
    where.createdAt = {};
    if (filters.from) where.createdAt.gte = filters.from;
    if (filters.to) where.createdAt.lte = filters.to;
  }

  const q = filters?.q?.trim();
  if (q) {
    const jsonGroups = parseJsonSearchGroups(q);
    if (jsonGroups) {
      where.AND = jsonGroups;
    } else {
      where.OR = searchFields(q);
    }
  }

  return where;
}

function toEntry(row: {
  id: number;
  createdAt: Date;
  action: string;
  result: string;
  login: string | null;
  ip: string | null;
  userAgent: string | null;
  detail: string | null;
}): AuditEntry {
  return {
    id: row.id,
    at: row.createdAt.toISOString(),
    action: row.action as AuditAction,
    result: row.result === "failure" ? "failure" : "success",
    login: row.login,
    ip: row.ip,
    userAgent: row.userAgent,
    detail: row.detail,
  };
}

export async function listAuditLogs(options?: {
  page?: number;
  pageSize?: number;
  action?: string;
  result?: string;
  q?: string;
  from?: Date;
  to?: Date;
}): Promise<AuditPage> {
  await flushAuditQueue();

  const page = Math.max(1, Math.floor(options?.page ?? 1));
  const pageSize = Math.min(10000, Math.max(1, Math.floor(options?.pageSize ?? 20)));
  const where = buildWhere(options);

  const [total, rows] = await prisma.$transaction([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { total, page, pageSize, rows: rows.map(toEntry) };
}

export async function readAudit(options?: {
  limit?: number;
  action?: string;
  result?: string;
}): Promise<AuditEntry[]> {
  const limit = Math.min(Math.max(options?.limit ?? 100, 1), 100);
  const result = await listAuditLogs({
    page: 1,
    pageSize: limit,
    action: options?.action,
    result: options?.result,
  });
  return result.rows;
}

export async function clearAuditLogs(filters?: AuditFilters): Promise<number> {
  await flushAuditQueue();
  const result = await prisma.auditLog.deleteMany({ where: buildWhere(filters) });
  return result.count;
}

/** 删除超过保留天数的审计日志；保留天数由安全分区配置。 */
export async function cleanupAuditLogs(retentionDays: number): Promise<number> {
  await flushAuditQueue();
  const days = Math.max(1, Math.floor(retentionDays));
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const result = await prisma.auditLog.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });
  return result.count;
}
