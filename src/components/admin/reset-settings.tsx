"use client";

import { useState, type ChangeEvent } from "react";
import { RotateCcw, Save } from "lucide-react";

import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  Field,
  Input,
  Spinner,
} from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { Tooltip } from "@/components/ui/tooltip";
import { useToast } from "@/components/ui/toast";
import { defaultConfig, type SecurityConfig } from "@/server/config/schema";
import {
  saveAdminSection,
  useAdminConfig,
  type AdminConfigResponse,
} from "@/components/admin/use-admin-config";

const LIMITS: Record<keyof SecurityConfig, { min: number; max: number }> = {
  changePerIp: { min: 1, max: 100 },
  changePerLogin: { min: 1, max: 50 },
  changeWindowMinutes: { min: 1, max: 60 },
  resetPerIp: { min: 1, max: 100 },
  resetPerLogin: { min: 1, max: 50 },
  resetWindowMinutes: { min: 1, max: 60 },
  adminLoginPerIp: { min: 1, max: 50 },
  adminLoginWindowMinutes: { min: 1, max: 60 },
  auditRetentionDays: { min: 1, max: 365 },
};

function clampValue(key: keyof SecurityConfig, value: number): number {
  const { min, max } = LIMITS[key];
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

export function SecuritySettings() {
  const { data, setData, loading, error } = useAdminConfig();

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Spinner /> 正在读取配置…
      </div>
    );
  }

  if (!data) {
    return <Alert variant="error">{error ?? "配置加载失败"}</Alert>;
  }

  return <SecurityForm data={data} onSaved={setData} />;
}

function SecurityForm({
  data,
  onSaved,
}: {
  data: AdminConfigResponse;
  onSaved: (data: AdminConfigResponse) => void;
}) {
  const [security, setSecurity] = useState<SecurityConfig>(data.config.security);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  function update<K extends keyof SecurityConfig>(key: K, value: SecurityConfig[K]) {
    setSecurity((current) => ({ ...current, [key]: value }));
  }

  function updateNumber(key: keyof SecurityConfig, raw: string) {
    const value = Number(raw);
    if (!Number.isFinite(value)) {
      update(key, LIMITS[key].min);
      return;
    }
    update(key, Math.min(LIMITS[key].max, Math.trunc(value)));
  }

  function normalizeNumber(key: keyof SecurityConfig) {
    update(key, clampValue(key, security[key]));
  }

  function numericProps(key: keyof SecurityConfig) {
    return {
      type: "number" as const,
      min: LIMITS[key].min,
      max: LIMITS[key].max,
      value: security[key],
      onChange: (event: ChangeEvent<HTMLInputElement>) => updateNumber(key, event.target.value),
      onBlur: () => normalizeNumber(key),
    };
  }

  function normalizedSecurity(): SecurityConfig {
    return {
      changePerIp: clampValue("changePerIp", security.changePerIp),
      changePerLogin: clampValue("changePerLogin", security.changePerLogin),
      changeWindowMinutes: clampValue("changeWindowMinutes", security.changeWindowMinutes),
      resetPerIp: clampValue("resetPerIp", security.resetPerIp),
      resetPerLogin: clampValue("resetPerLogin", security.resetPerLogin),
      resetWindowMinutes: clampValue("resetWindowMinutes", security.resetWindowMinutes),
      adminLoginPerIp: clampValue("adminLoginPerIp", security.adminLoginPerIp),
      adminLoginWindowMinutes: clampValue(
        "adminLoginWindowMinutes",
        security.adminLoginWindowMinutes,
      ),
      auditRetentionDays: clampValue("auditRetentionDays", security.auditRetentionDays),
    };
  }

  function restoreDefaults() {
    setSecurity(defaultConfig().security);
  }

  async function handleSave() {
    const normalized = normalizedSecurity();
    setSecurity(normalized);
    setSaving(true);
    try {
      const result = await saveAdminSection("security", normalized, data.versions.security);
      onSaved({
        ...data,
        versions: { ...data.versions, security: result.version },
        config: { ...data.config, security: normalized },
      });
      if (result.cleanup) {
        const { deleted, retentionDays } = result.cleanup;
        toast.success(
          deleted > 0
            ? `参数已保存，并清理了 ${deleted} 条超过 ${retentionDays} 天的审计日志。`
            : `参数已保存，没有超过 ${retentionDays} 天的审计日志。`,
        );
      } else {
        toast.success("限流与审计参数已保存。");
      }
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader title="限流与审计" description="固定窗口限流；单实例进程内计数，重启后清零。" />
      <CardContent className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-3 lg:gap-0 lg:divide-x lg:divide-border">
          <section className="space-y-4 lg:pr-6">
            <div>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">修改密码</p>
              <p className="mt-0.5 text-xs text-muted">
                公开改密接口按 IP 与登录名的固定窗口限流。
              </p>
            </div>
            <div className="space-y-4">
              <Field label="每 IP 次数" htmlFor="changePerIp" hint="范围：1-100">
                <Input id="changePerIp" {...numericProps("changePerIp")} />
              </Field>
              <Field label="每登录名次数" htmlFor="changePerLogin" hint="范围：1-50">
                <Input id="changePerLogin" {...numericProps("changePerLogin")} />
              </Field>
              <Field label="窗口（分钟）" htmlFor="changeWindow" hint="范围：1-60 分钟">
                <Input id="changeWindow" {...numericProps("changeWindowMinutes")} />
              </Field>
            </div>
          </section>

          <section className="space-y-4 lg:px-6">
            <div>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">重置申请</p>
              <p className="mt-0.5 text-xs text-muted">重置申请与确认共用的 IP、登录名限流。</p>
            </div>
            <div className="space-y-4">
              <Field label="每 IP 次数" htmlFor="resetPerIp" hint="范围：1-100">
                <Input id="resetPerIp" {...numericProps("resetPerIp")} />
              </Field>
              <Field label="每登录名次数" htmlFor="resetPerLogin" hint="范围：1-50">
                <Input id="resetPerLogin" {...numericProps("resetPerLogin")} />
              </Field>
              <Field label="窗口（分钟）" htmlFor="resetWindow" hint="范围：1-60 分钟">
                <Input id="resetWindow" {...numericProps("resetWindowMinutes")} />
              </Field>
            </div>
          </section>

          <section className="space-y-4 lg:pl-6">
            <div>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                管理登录与审计
              </p>
              <p className="mt-0.5 text-xs text-muted">
                管理后台登录失败限流，以及审计日志的保留周期。
              </p>
            </div>
            <div className="space-y-4">
              <Field label="每 IP 失败次数" htmlFor="adminPerIp" hint="范围：1-50">
                <Input id="adminPerIp" {...numericProps("adminLoginPerIp")} />
              </Field>
              <Field label="窗口（分钟）" htmlFor="adminWindow" hint="范围：1-60 分钟">
                <Input id="adminWindow" {...numericProps("adminLoginWindowMinutes")} />
              </Field>
              <Field
                label="审计保留（天）"
                htmlFor="auditRetention"
                hint="范围：1-365 天；修改保留天数并保存后清理过期日志"
              >
                <Input id="auditRetention" {...numericProps("auditRetentionDays")} />
              </Field>
            </div>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-5">
          <Tooltip content="恢复该卡片的默认配置，保存后生效" side="top">
            <Button variant="secondary" onClick={restoreDefaults}>
              <RotateCcw className="size-4" />
              恢复默认
            </Button>
          </Tooltip>
          <Button loading={saving} onClick={handleSave}>
            <Save className="size-4" />
            保存
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
