"use client";

import { useState } from "react";
import { Mail, RotateCcw, Save, Send } from "lucide-react";

import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Field,
  Input,
  Spinner,
  Textarea,
  ToggleRow,
} from "@/components/ui";
import { apiFetch, errorMessage } from "@/lib/api";
import { PasswordInput } from "@/components/ui/password-input";
import { Tooltip } from "@/components/ui/tooltip";
import { useToast } from "@/components/ui/toast";
import { defaultConfig, type ResetConfig, type SmtpConfig } from "@/server/config/schema";
import {
  saveAdminSection,
  useAdminConfig,
  type AdminConfigResponse,
} from "@/components/admin/use-admin-config";

const TOKEN_TTL_MIN = 10;
const TOKEN_TTL_MAX = 180;

function clampTokenTtl(value: number): number {
  if (!Number.isFinite(value)) return TOKEN_TTL_MIN;
  return Math.min(TOKEN_TTL_MAX, Math.max(TOKEN_TTL_MIN, Math.trunc(value)));
}

/** 输入过程中只限制上限，避免打断 10-99 这类多位数的输入；下限在失焦时收敛。 */
function normalizeTokenTtlInput(value: number): number {
  if (!Number.isFinite(value)) return TOKEN_TTL_MIN;
  return Math.min(TOKEN_TTL_MAX, Math.max(0, Math.trunc(value)));
}

export function MailSettings() {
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

  return <MailForm data={data} onSaved={setData} />;
}

function MailForm({
  data,
  onSaved,
}: {
  data: AdminConfigResponse;
  onSaved: (data: AdminConfigResponse) => void;
}) {
  const [smtp, setSmtp] = useState<SmtpConfig>(data.config.smtp);
  const [reset, setReset] = useState<ResetConfig>(data.config.reset);
  const [authPassword, setAuthPassword] = useState("");
  const [busy, setBusy] = useState<"smtp" | "templates" | "reset" | "test" | null>(null);
  const toast = useToast();

  function update<K extends keyof SmtpConfig>(key: K, value: SmtpConfig[K]) {
    setSmtp((current) => ({ ...current, [key]: value }));
  }

  function updateSecure(value: boolean) {
    setSmtp((current) => ({
      ...current,
      secure: value,
      startTLS: value ? false : current.startTLS,
    }));
  }

  function updateStartTLS(value: boolean) {
    setSmtp((current) => ({
      ...current,
      startTLS: value,
      secure: value ? false : current.secure,
    }));
  }

  function updateReset<K extends keyof ResetConfig>(key: K, value: ResetConfig[K]) {
    setReset((current) => ({ ...current, [key]: value }));
  }

  function restoreResetDefaults() {
    setReset(defaultConfig().reset);
  }

  async function handleSaveReset() {
    const normalized = {
      ...reset,
      tokenTtlMinutes: clampTokenTtl(reset.tokenTtlMinutes),
    };
    setReset(normalized);
    setBusy("reset");
    try {
      const result = await saveAdminSection("reset", normalized, data.versions.reset);
      onSaved({
        ...data,
        versions: { ...data.versions, reset: result.version },
        config: { ...data.config, reset: normalized },
      });
      toast.success("找回密码配置已保存。");
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setBusy(null);
    }
  }

  function validateSmtpConnection(): string | null {
    if (!smtp.host.trim()) return "SMTP 主机不能为空";
    if (!Number.isFinite(smtp.port) || smtp.port <= 0) return "端口不能为空";
    if (!smtp.fromEmail.trim()) return "发件邮箱不能为空";
    if (!Number.isFinite(smtp.port) || smtp.port < 1 || smtp.port > 65535) {
      return "端口需为 1-65535";
    }
    return null;
  }

  function validateTemplates(): string | null {
    if (!smtp.resetSubject.trim()) return "重置邮件主题不能为空";
    if (!smtp.resetBody.trim()) return "重置邮件正文不能为空";
    if (!smtp.changeSubject.trim()) return "改密邮件主题不能为空";
    if (!smtp.changeBody.trim()) return "改密邮件正文不能为空";
    if (!smtp.resetBody.includes("{url}")) return "重置邮件正文必须包含 {url} 占位符";
    return null;
  }

  async function handleSave(target: "smtp" | "templates") {
    const validationError = target === "smtp" ? validateSmtpConnection() : validateTemplates();
    if (validationError) {
      toast.error(validationError);
      return;
    }

    const connectionFields = {
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      startTLS: smtp.startTLS,
      rejectUnauthorized: smtp.rejectUnauthorized,
      authUser: smtp.authUser,
      fromEmail: smtp.fromEmail,
      fromName: smtp.fromName,
      publicBaseUrl: smtp.publicBaseUrl,
      testRecipient: smtp.testRecipient,
    };
    const templateFields = {
      notifyOnChange: smtp.notifyOnChange,
      resetSubject: smtp.resetSubject,
      resetBody: smtp.resetBody,
      changeSubject: smtp.changeSubject,
      changeBody: smtp.changeBody,
    };
    const savedFields = target === "smtp" ? connectionFields : templateFields;
    const nextSecret = target === "smtp" && authPassword ? authPassword : "";

    setBusy(target);
    try {
      const result = await saveAdminSection(
        "smtp",
        { ...savedFields, ...(nextSecret ? { authPassword: nextSecret } : {}) },
        data.versions.smtp,
      );
      onSaved({
        ...data,
        versions: { ...data.versions, smtp: result.version },
        config: { ...data.config, smtp: { ...data.config.smtp, ...savedFields } },
        secretStatus: nextSecret ? { ...data.secretStatus, smtpPassword: true } : data.secretStatus,
      });
      if (nextSecret) setAuthPassword("");
      toast.success(target === "smtp" ? "邮件配置已保存。" : "邮件模板已保存。");
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setBusy(null);
    }
  }

  async function handleTest() {
    const to = smtp.testRecipient.trim();
    if (!to) {
      toast.error("测试收件地址不能为空");
      return;
    }

    setBusy("test");
    try {
      await apiFetch<{ message: string }>("/api/admin/mail/test", {
        method: "POST",
        body: JSON.stringify({ to }),
      });
      toast.success(`测试邮件已发送到 ${to}`);
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setBusy(null);
    }
  }

  function restoreTemplateDefaults() {
    const defaults = defaultConfig().smtp;
    setSmtp((current) => ({
      ...current,
      notifyOnChange: defaults.notifyOnChange,
      resetSubject: defaults.resetSubject,
      resetBody: defaults.resetBody,
      changeSubject: defaults.changeSubject,
      changeBody: defaults.changeBody,
    }));
  }

  const savedSmtpConfigured = Boolean(
    data.config.smtp.host.trim() && data.config.smtp.fromEmail.trim(),
  );

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-5">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <Mail className="size-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-foreground">邮件与通知</h2>
                <p className="mt-1 text-sm text-muted">
                  SMTP 用于发送密码重置与改密通知邮件；找回密码入口在「找回密码」卡片中配置。
                </p>
              </div>
            </div>
            <Badge tone={savedSmtpConfigured ? "green" : "slate"}>
              {savedSmtpConfigured ? "已配置" : "未配置"}
            </Badge>
          </div>

          <CardContent className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="SMTP 主机" htmlFor="smtpHost" requiredMark>
                <Input
                  id="smtpHost"
                  value={smtp.host}
                  onChange={(event) => update("host", event.target.value)}
                  placeholder="smtp.company.com"
                />
              </Field>
              <Field label="端口" htmlFor="smtpPort" requiredMark>
                <Input
                  id="smtpPort"
                  type="number"
                  min={1}
                  max={65535}
                  value={smtp.port}
                  onChange={(event) => update("port", Number(event.target.value))}
                />
              </Field>

              <Field label="SMTP 用户名" htmlFor="smtpUser">
                <Input
                  id="smtpUser"
                  value={smtp.authUser}
                  onChange={(event) => update("authUser", event.target.value)}
                  placeholder="留空表示无认证"
                />
              </Field>
              <Field label="SMTP 密码 / 授权码" htmlFor="smtpPassword">
                <PasswordInput
                  id="smtpPassword"
                  autoComplete="new-password"
                  value={authPassword}
                  onChange={(event) => setAuthPassword(event.target.value)}
                  placeholder={
                    data.secretStatus.smtpPassword ? "已配置，留空则不修改" : "请输入 SMTP 密码"
                  }
                />
              </Field>

              <Field label="发件邮箱" htmlFor="fromEmail" requiredMark>
                <Input
                  id="fromEmail"
                  type="email"
                  value={smtp.fromEmail}
                  onChange={(event) => update("fromEmail", event.target.value)}
                  placeholder="noreply@company.com"
                />
              </Field>
              <Field label="发件人名称" htmlFor="fromName">
                <Input
                  id="fromName"
                  value={smtp.fromName}
                  onChange={(event) => update("fromName", event.target.value)}
                />
              </Field>

              <Field
                label="站点访问地址（可选）"
                htmlFor="publicBaseUrl"
                hint="用于拼接重置链接；留空使用当前请求域名"
              >
                <Input
                  id="publicBaseUrl"
                  value={smtp.publicBaseUrl}
                  onChange={(event) => update("publicBaseUrl", event.target.value)}
                  placeholder="https://password.company.com"
                />
              </Field>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <ToggleRow
                label="隐式 TLS"
                description="通常用于 465 端口"
                checked={smtp.secure}
                onChange={updateSecure}
              />
              <ToggleRow
                label="STARTTLS"
                description="普通端口升级 TLS"
                checked={smtp.startTLS}
                onChange={updateStartTLS}
              />
              <ToggleRow
                label="跳过证书校验"
                description="仅用于自签名证书"
                checked={!smtp.rejectUnauthorized}
                onChange={(skip) => update("rejectUnauthorized", !skip)}
              />
            </div>

            <Field
              label="测试收件邮箱"
              htmlFor="testRecipient"
              hint="保存配置后，可用下方「发送测试邮件」验证 SMTP 是否可用"
            >
              <Input
                id="testRecipient"
                type="email"
                value={smtp.testRecipient}
                onChange={(event) => update("testRecipient", event.target.value)}
                placeholder="your@company.com"
              />
            </Field>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-5">
              <Button
                variant="secondary"
                loading={busy === "test"}
                disabled={!savedSmtpConfigured}
                onClick={handleTest}
              >
                <Send className="size-4" />
                发送测试邮件
              </Button>
              <Button loading={busy === "smtp"} onClick={() => void handleSave("smtp")}>
                <Save className="size-4" />
                保存配置
              </Button>
            </div>
            <p className="text-right text-xs text-muted">
              测试使用已保存的配置，请先保存再测试；测试结果会写入审计日志。
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="邮件模板"
            description={
              "支持占位符：重置邮件 {login} {url} {expiresMinutes} {appName}；通知邮件 {login} {appName}。"
            }
          />
          <CardContent className="space-y-5">
            <ToggleRow
              label="密码修改后发送通知"
              description="不包含明文密码"
              checked={smtp.notifyOnChange}
              onChange={(value) => update("notifyOnChange", value)}
            />

            <div className="space-y-3 border-t border-border pt-5">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">重置邮件</p>
              <Field label="邮件主题" htmlFor="resetSubject" requiredMark>
                <Input
                  id="resetSubject"
                  value={smtp.resetSubject}
                  onChange={(event) => update("resetSubject", event.target.value)}
                />
              </Field>
              <Field
                label="邮件正文"
                htmlFor="resetBody"
                hint="必须包含 {url} 占位符，用于生成重置链接"
                requiredMark
              >
                <Textarea
                  id="resetBody"
                  rows={8}
                  value={smtp.resetBody}
                  onChange={(event) => update("resetBody", event.target.value)}
                />
              </Field>
            </div>

            <div className="space-y-3 border-t border-border pt-5">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">修改通知</p>
              <Field label="邮件主题" htmlFor="changeSubject" requiredMark>
                <Input
                  id="changeSubject"
                  value={smtp.changeSubject}
                  onChange={(event) => update("changeSubject", event.target.value)}
                />
              </Field>
              <Field label="邮件正文" htmlFor="changeBody" requiredMark>
                <Textarea
                  id="changeBody"
                  rows={6}
                  value={smtp.changeBody}
                  onChange={(event) => update("changeBody", event.target.value)}
                />
              </Field>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-5">
              <Tooltip content="恢复该卡片的默认配置，保存后生效" side="top">
                <Button variant="secondary" onClick={restoreTemplateDefaults}>
                  <RotateCcw className="size-4" />
                  恢复默认
                </Button>
              </Tooltip>
              <Button loading={busy === "templates"} onClick={() => void handleSave("templates")}>
                <Save className="size-4" />
                保存配置
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <aside className="order-first xl:order-none xl:sticky xl:top-20 xl:self-start">
        <Card>
          <CardHeader title="找回密码" description="控制邮件重置入口与一次性链接的有效期。" />
          <CardContent className="space-y-5">
            <div className="space-y-3">
              <ToggleRow
                label="启用邮件重置"
                description="开启后登录页显示找回密码入口"
                checked={reset.enabled}
                onChange={(value) => updateReset("enabled", value)}
              />
              <ToggleRow
                label="邮箱从 AD 读取"
                description="开启后用户只需输入登录名"
                checked={reset.mailAddressUseLdap}
                onChange={(value) => updateReset("mailAddressUseLdap", value)}
              />
              <ToggleRow
                label="统一提示防枚举"
                description="无论账号是否存在都返回同一提示"
                checked={reset.obscureUserNotFound}
                onChange={(value) => updateReset("obscureUserNotFound", value)}
              />
              <ToggleRow
                label="重置后要求下次登录改密"
                description="将密码标记为过期，下次登录强制修改"
                checked={reset.forceChangeAfterReset}
                onChange={(value) => updateReset("forceChangeAfterReset", value)}
              />
            </div>

            <Field label="令牌有效期（分钟）" htmlFor="tokenTtl" hint="范围为：10-180 分钟">
              <Input
                id="tokenTtl"
                type="number"
                value={reset.tokenTtlMinutes}
                onChange={(event) =>
                  updateReset("tokenTtlMinutes", normalizeTokenTtlInput(Number(event.target.value)))
                }
                onBlur={() => updateReset("tokenTtlMinutes", clampTokenTtl(reset.tokenTtlMinutes))}
              />
            </Field>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-5">
              <Tooltip content="恢复该卡片的默认配置，保存后生效" side="top">
                <Button variant="secondary" onClick={restoreResetDefaults}>
                  <RotateCcw className="size-4" />
                  恢复默认
                </Button>
              </Tooltip>
              <Button loading={busy === "reset"} onClick={handleSaveReset}>
                <Save className="size-4" />
                保存
              </Button>
            </div>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
