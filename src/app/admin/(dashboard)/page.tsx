import Link from "next/link";
import {
  ArrowRight,
  CircleAlert,
  KeyRound,
  RotateCcw,
  ScrollText,
  Send,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";

import { OverviewTrendCard } from "@/components/admin/overview-trend-card";
import { Alert } from "@/components/ui";
import { Tooltip } from "@/components/ui/tooltip";
import { adminHref } from "@/lib/admin-path";
import { cn } from "@/lib/cn";
import { getAdminContextPath } from "@/server/config/context-path";
import { getRuntimeConfig, isAdConfigured, isSmtpConfigured } from "@/server/config/store";
import { getOverviewStats } from "@/server/services/overview";

export const dynamic = "force-dynamic";

type StatusTone = "green" | "amber" | "slate";

const STATUS_TONES: Record<StatusTone, { chip: string; dot: string }> = {
  green: {
    chip: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/50",
    dot: "bg-emerald-500",
  },
  amber: {
    chip: "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300 dark:hover:bg-amber-900/50",
    dot: "bg-amber-500",
  },
  slate: {
    chip: "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300 dark:hover:bg-slate-800",
    dot: "bg-slate-400",
  },
};

export default async function AdminOverviewPage() {
  const contextPath = getAdminContextPath();

  let runtime: Awaited<ReturnType<typeof getRuntimeConfig>>;
  let stats: Awaited<ReturnType<typeof getOverviewStats>>;
  try {
    [runtime, stats] = await Promise.all([getRuntimeConfig(), getOverviewStats()]);
  } catch (error) {
    return (
      <Alert variant="error">
        概览读取失败：
        {error instanceof Error ? error.message : "请检查 SQLite 数据库与 SSP_SECRET_KEY"}
      </Alert>
    );
  }

  const { config, secrets } = runtime;
  const adReady = isAdConfigured(config, secrets);
  const smtpReady = isSmtpConfigured(config, secrets);
  const resetReady = config.reset.enabled && smtpReady;
  const resetText = resetReady ? "已启用" : config.reset.enabled ? "待配置" : "已关闭";
  const resetTone: StatusTone = resetReady ? "green" : config.reset.enabled ? "amber" : "slate";

  const kpis: Array<{ label: string; value: number; icon: LucideIcon; description: string }> = [
    {
      label: "今日改密成功",
      value: stats.today.changes,
      icon: KeyRound,
      description: "今天成功修改密码的次数",
    },
    {
      label: "今日重置申请",
      value: stats.today.requests,
      icon: Send,
      description: "今天受理的重置申请次数",
    },
    {
      label: "今日重置成功",
      value: stats.today.resets,
      icon: RotateCcw,
      description: "今天成功重置密码的次数",
    },
    {
      label: "今日失败操作",
      value: stats.today.failures,
      icon: CircleAlert,
      description: "今天所有失败操作的总次数",
    },
  ];

  const labels = stats.trend.map((point) => point.label);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-foreground">概览</h1>
          <p className="mt-0.5 text-sm text-muted">
            查看今日操作、最近 7 天改密与重置趋势，以及常用配置入口。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip
            href={adminHref(contextPath, "/ad")}
            label="AD 目录"
            value={adReady ? "已配置" : "待配置"}
            tone={adReady ? "green" : "amber"}
          />
          <StatusChip
            href={adminHref(contextPath, "/mail")}
            label="邮件服务"
            value={smtpReady ? "已配置" : "待配置"}
            tone={smtpReady ? "green" : "amber"}
          />
          <StatusChip
            href={adminHref(contextPath, "/mail")}
            label="找回密码"
            value={resetText}
            tone={resetTone}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((item) => (
          <KpiCard key={item.label} {...item} />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <OverviewTrendCard
          kind="change"
          title="最近 7 天修改密码"
          description="成功修改密码次数"
          total={stats.changes7d}
          values={stats.trend.map((point) => point.changes)}
          labels={labels}
        />
        <OverviewTrendCard
          kind="reset"
          title="最近 7 天重置密码"
          description="成功完成重置次数"
          total={stats.resets7d}
          values={stats.trend.map((point) => point.resets)}
          labels={labels}
        />
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <QuickLink
          href={adminHref(contextPath, "/password")}
          icon={KeyRound}
          title="密码规则"
          description="长度、字符类别、禁止词与强度预检"
        />
        <QuickLink
          href={adminHref(contextPath, "/reset")}
          icon={SlidersHorizontal}
          title="限流与审计"
          description="改密、重置与管理登录限流参数"
        />
        <QuickLink
          href={adminHref(contextPath, "/audit")}
          icon={ScrollText}
          title="审计日志"
          description="检索、筛选、导出与清理审计记录"
        />
      </div>
    </div>
  );
}

function StatusChip({
  href,
  label,
  value,
  tone,
}: {
  href: string;
  label: string;
  value: string;
  tone: StatusTone;
}) {
  const styles = STATUS_TONES[tone];
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
        styles.chip,
      )}
    >
      <span className={cn("size-1.5 rounded-full", styles.dot)} />
      {label} · {value}
    </Link>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  description,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  description: string;
}) {
  return (
    <Tooltip content={description} side="top" align="center" className="w-full">
      <div className="group w-full rounded-xl border border-border bg-surface p-4 transition-all duration-300 ease-out hover:-translate-y-1 hover:border-primary/60 hover:shadow-[0_10px_28px_-14px_rgba(37,99,235,0.55)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
        <div className="flex items-center gap-2 text-muted">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary-soft text-primary transition-colors duration-300 group-hover:bg-primary group-hover:text-white">
            <Icon className="size-4" />
          </span>
          <span className="text-xs">{label}</span>
        </div>
        <p className="mt-2 text-xl font-semibold tabular-nums text-foreground">{value}</p>
      </div>
    </Tooltip>
  );
}

function QuickLink({
  href,
  icon: Icon,
  title,
  description,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-start gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-sm font-semibold text-foreground">
          {title}
          <ArrowRight className="size-3.5 text-muted transition-transform group-hover:translate-x-0.5" />
        </span>
        <span className="mt-1 block text-xs leading-relaxed text-muted">{description}</span>
      </span>
    </Link>
  );
}
