import { requireAdmin } from "@/server/auth/admin-session";
import { getClientIp } from "@/server/http/request-ip";
import { ok, withApi } from "@/server/http/response";
import { audit, clearAuditLogs, listAuditLogs, type AuditFilters } from "@/server/services/audit";

export const runtime = "nodejs";

function parseDate(value: string | null): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function readFilters(url: URL): AuditFilters {
  const result = url.searchParams.get("result") ?? undefined;
  return {
    action: url.searchParams.get("action") || undefined,
    result: result === "success" || result === "failure" ? result : undefined,
    q: url.searchParams.get("q")?.trim() || undefined,
    from: parseDate(url.searchParams.get("from")),
    to: parseDate(url.searchParams.get("to")),
  };
}

export async function GET(request: Request) {
  return withApi(async () => {
    await requireAdmin();
    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(10, Number(url.searchParams.get("pageSize") ?? 20) || 20),
    );

    const data = await listAuditLogs({ page, pageSize, ...readFilters(url) });
    return ok(data);
  });
}

export async function DELETE(request: Request) {
  return withApi(async () => {
    await requireAdmin();
    const url = new URL(request.url);
    const filters = readFilters(url);
    const deleted = await clearAuditLogs(filters);

    await audit({
      action: "admin.audit.clear",
      result: "success",
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? undefined,
      detail: {
        deleted,
        action: filters.action,
        result: filters.result,
        query: filters.q,
        from: filters.from?.toISOString(),
        to: filters.to?.toISOString(),
      },
    });

    return ok({ deleted });
  });
}
