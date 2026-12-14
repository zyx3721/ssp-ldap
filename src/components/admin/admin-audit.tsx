"use client";

import { Activity, Download, Search, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import useSWR from "swr";

import { AuditExportDialog } from "@/components/admin/audit-export-dialog";
import { Badge, Button } from "@/components/ui";
import {
  DateRangePicker,
  EMPTY_DATE_TIME_RANGE,
  type DateTimeRange,
} from "@/components/ui/date-range-picker";
import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { SelectMenu } from "@/components/ui/select-menu";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { apiFetch } from "@/lib/api";
import { compactAuditDetail, prettyAuditDetail } from "@/lib/audit-detail";
import { ACTION_LABELS, AUDIT_ACTIONS, AUDIT_RESULTS, RESULT_LABELS } from "@/lib/audit-labels";
import type { AuditPageResponse, AuditRow } from "@/lib/audit-types";
import { formatDate, formatIp } from "@/lib/format";

const fetcher = (url: string) => apiFetch<AuditPageResponse>(url);

function buildFilterParams(
  action: string,
  result: string,
  query: string,
  range: DateTimeRange,
): Record<string, string> {
  const params: Record<string, string> = {};
  if (action) params.action = action;
  if (result) params.result = result;
  if (query) params.q = query;
  if (range.startDate && range.endDate) {
    const startTime = range.startTime || "00:00";
    const endTime = range.endTime || "23:59";
    params.from = new Date(`${range.startDate}T${startTime}:00`).toISOString();
    params.to = new Date(`${range.endDate}T${endTime}:59.999`).toISOString();
  }
  return params;
}

export function AdminAudit() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [resultFilter, setResultFilter] = useState("");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditQuery, setAuditQuery] = useState("");
  const [range, setRange] = useState<DateTimeRange>(EMPTY_DATE_TIME_RANGE);
  const [exportOpen, setExportOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const filterParams = buildFilterParams(actionFilter, resultFilter, auditQuery, range);
  const auditParams = new URLSearchParams({
    page: String(page),
    pageSize: "20",
    ...filterParams,
  });
  const auditKey = `/api/admin/audit?${auditParams.toString()}`;
  const {
    data: auditData,
    isLoading: auditLoading,
    error: auditError,
    mutate: mutateAudit,
  } = useSWR<AuditPageResponse>(auditKey, fetcher);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAuditQuery(auditSearch.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [auditSearch]);

  const auditRows = auditData?.rows ?? [];
  const totalPages = auditData ? Math.max(1, Math.ceil(auditData.total / auditData.pageSize)) : 1;

  const clearLogs = async () => {
    setClearing(true);
    try {
      const query = new URLSearchParams(filterParams).toString();
      const result = await apiFetch<{ deleted: number }>(
        `/api/admin/audit${query ? `?${query}` : ""}`,
        { method: "DELETE" },
      );
      toast.success(`已清空 ${result.deleted} 条审计日志`);
      setClearOpen(false);
      setPage(1);
      await mutateAudit();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "清空审计日志失败");
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">审计日志</h2>
        <p className="mt-0.5 text-sm text-muted">
          记录改密、重置申请、重置结果、管理登录与配置变更；不包含密码或令牌。
        </p>
      </div>

      <section className="overflow-hidden rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex shrink-0 items-center gap-2">
            <Activity className="size-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">审计日志</h3>
          </div>
          <div className="scrollbar-hide -my-1 min-w-0 flex-1 overflow-x-auto py-1">
            <div className="flex w-max min-w-full items-center justify-end gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
                <input
                  value={auditSearch}
                  onChange={(event) => setAuditSearch(event.target.value)}
                  placeholder="搜索登录名、IP、User-Agent、详情"
                  aria-label="搜索审计日志"
                  className="h-8 w-72 rounded-lg border border-border bg-surface pl-7 pr-2 text-xs text-foreground placeholder:text-muted/70 focus:border-primary focus:outline-none"
                />
              </div>

              <DateRangePicker
                value={range}
                ariaLabel="审计时间范围"
                onChange={(next) => {
                  setRange(next);
                  setPage(1);
                }}
              />

              <SelectMenu
                ariaLabel="动作筛选"
                value={actionFilter}
                onChange={(value) => {
                  setActionFilter(value);
                  setPage(1);
                }}
                options={[
                  { value: "", label: "全部动作" },
                  ...AUDIT_ACTIONS.map((action) => ({
                    value: action,
                    label: ACTION_LABELS[action] ?? action,
                  })),
                ]}
                className="w-40"
              />

              <SelectMenu
                ariaLabel="结果筛选"
                value={resultFilter}
                onChange={(value) => {
                  setResultFilter(value);
                  setPage(1);
                }}
                options={[{ value: "", label: "全部结果" }, ...AUDIT_RESULTS]}
                className="w-28"
              />

              <Button
                variant="secondary"
                size="sm"
                onClick={() => setExportOpen(true)}
                disabled={!auditData?.total}
              >
                <Download className="size-3.5" />
                导出
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                onClick={() => setClearOpen(true)}
                disabled={!auditData?.total || clearing}
              >
                <Trash2 className="size-3.5" />
                清空
              </Button>
            </div>
          </div>
        </div>

        {auditLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        ) : auditError ? (
          <div className="p-4">
            <ErrorState onRetry={() => void mutateAudit()} />
          </div>
        ) : auditRows.length === 0 ? (
          <EmptyState
            icon={<Activity className="size-6" />}
            title="暂无审计记录"
            description="修改密码、重置密码和管理操作会记录在这里"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1180px] table-fixed text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs text-muted">
                <tr>
                  <th className="w-40 px-4 py-2.5 text-center font-medium">时间</th>
                  <th className="w-28 px-4 py-2.5 text-center font-medium">登录名</th>
                  <th className="w-36 px-4 py-2.5 text-center font-medium">动作</th>
                  <th className="w-24 px-4 py-2.5 text-center font-medium">结果</th>
                  <th className="w-32 px-4 py-2.5 text-center font-medium">IP</th>
                  <th className="w-72 px-4 py-2.5 text-center font-medium">User-Agent</th>
                  <th className="px-4 py-2.5 text-center font-medium">详情</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {auditRows.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-muted/50">
                    <td className="whitespace-nowrap px-4 py-2.5 text-center text-xs text-muted">
                      {formatDate(row.at)}
                    </td>
                    <td className="px-4 py-2.5 text-center text-xs text-foreground">
                      <LoginCell value={row.login} />
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <span className="text-xs text-foreground">
                        {ACTION_LABELS[row.action] ?? row.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <Badge tone={row.result === "success" ? "green" : "red"}>
                        {RESULT_LABELS[row.result] ?? row.result}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-center text-xs text-muted">
                      {formatIp(row.ip)}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <UserAgentCell value={row.userAgent} />
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <AuditDetailCell row={row} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={page}
          totalPages={totalPages}
          total={auditData?.total ?? 0}
          unit="条记录"
          onPageChange={setPage}
          className="py-2.5"
        />
      </section>

      {exportOpen ? (
        <AuditExportDialog
          open
          onClose={() => setExportOpen(false)}
          total={auditData?.total ?? 0}
          filters={filterParams}
        />
      ) : null}

      <Modal
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        title="清空审计日志"
        footer={
          <>
            <Button variant="secondary" onClick={() => setClearOpen(false)}>
              取消
            </Button>
            <Button variant="danger" loading={clearing} onClick={() => void clearLogs()}>
              确认清空
            </Button>
          </>
        }
      >
        <p className="text-sm text-foreground">
          确定清空当前筛选下的 {auditData?.total ?? 0} 条审计日志吗？
        </p>
        <p className="mt-2 text-xs text-danger">清空后不可恢复；操作本身会保留一条清空审计记录。</p>
      </Modal>
    </div>
  );
}

function LoginCell({ value }: { value: string | null }) {
  if (!value) return <span className="text-xs text-muted">-</span>;

  return (
    <Tooltip
      content={
        <span className="block max-w-[460px] break-all text-left font-mono text-[11px] leading-5">
          {value}
        </span>
      }
      multiline
      fitViewport
      contentStyle={{ maxWidth: "min(560px, calc(100vw - 32px))" }}
      className="w-full justify-center"
    >
      <span className="block max-w-32 truncate">{value}</span>
    </Tooltip>
  );
}

function UserAgentCell({ value }: { value: string | null }) {
  if (!value) return <span className="text-xs text-muted">-</span>;

  return (
    <Tooltip
      content={
        <span className="block max-w-[460px] break-all text-left font-mono text-[11px] leading-5">
          {value}
        </span>
      }
      multiline
      fitViewport
      contentStyle={{ maxWidth: "min(560px, calc(100vw - 32px))" }}
      className="w-full justify-center"
    >
      <span className="block w-full truncate text-xs text-muted">{value}</span>
    </Tooltip>
  );
}

function AuditDetailCell({ row }: { row: AuditRow }) {
  const detailText = prettyAuditDetail(row.detail);
  const preview = compactAuditDetail(row.detail);

  return (
    <Tooltip
      content={
        <pre className="whitespace-pre-wrap break-all text-left font-mono text-[11px] leading-5">
          {detailText}
        </pre>
      }
      multiline
      fitViewport
      contentStyle={{ maxWidth: "min(560px, calc(100vw - 32px))" }}
      className="w-full justify-center"
    >
      <span className="block w-full truncate text-xs text-muted">{preview}</span>
    </Tooltip>
  );
}
