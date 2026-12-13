import { requireAdmin } from "@/server/auth/admin-session";
import { getClientIp } from "@/server/http/request-ip";
import { withApi } from "@/server/http/response";
import { audit, listAuditLogs, type AuditFilters } from "@/server/services/audit";
import {
  buildAuditExportFile,
  isAuditExportFormat,
  parseAuditExportFields,
  sanitizeAuditExportName,
} from "@/server/services/audit-export";

export const runtime = "nodejs";

const MAX_EXPORT_ROWS = 10000;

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
    const filters = readFilters(url);
    const formatParam = url.searchParams.get("format");
    const format = isAuditExportFormat(formatParam) ? formatParam : "xlsx";
    const fields = parseAuditExportFields(url.searchParams.get("fields"));
    const filename = sanitizeAuditExportName(url.searchParams.get("name"));

    const { rows } = await listAuditLogs({
      page: 1,
      pageSize: MAX_EXPORT_ROWS,
      ...filters,
    });
    const file = await buildAuditExportFile(rows, fields, format);

    await audit({
      action: "admin.audit.export",
      result: "success",
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? undefined,
      detail: {
        count: rows.length,
        format,
        fields,
        action: filters.action,
        result: filters.result,
        query: filters.q,
        from: filters.from?.toISOString(),
        to: filters.to?.toISOString(),
      },
    });

    const encodedName = encodeURIComponent(`${filename}.${file.extension}`);
    return new Response(file.body as unknown as BodyInit, {
      headers: {
        "Content-Type": file.contentType,
        "Content-Disposition": `attachment; filename="ssp-ldap-audit-${Date.now()}.${file.extension}"; filename*=UTF-8''${encodedName}`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
