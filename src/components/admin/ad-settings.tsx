"use client";

import { useState } from "react";
import { RotateCcw, Save, Send, ServerCog } from "lucide-react";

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
import { SelectMenu } from "@/components/ui/select-menu";
import { PasswordInput } from "@/components/ui/password-input";
import { Tooltip } from "@/components/ui/tooltip";
import { apiFetch, errorMessage } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { defaultConfig, type AdConfig } from "@/server/config/schema";
import {
  saveAdminSection,
  useAdminConfig,
  type AdminConfigResponse,
} from "@/components/admin/use-admin-config";

export function AdSettings() {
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

  return <AdForm data={data} onSaved={setData} />;
}

function AdForm({
  data,
  onSaved,
}: {
  data: AdminConfigResponse;
  onSaved: (data: AdminConfigResponse) => void;
}) {
  const [ad, setAd] = useState<AdConfig>(data.config.ad);
  const [bindPassword, setBindPassword] = useState("");
  const [testLogin, setTestLogin] = useState("");
  const [busy, setBusy] = useState<"ad" | "identity" | "test" | null>(null);
  const toast = useToast();

  function update<K extends keyof AdConfig>(key: K, value: AdConfig[K]) {
    setAd((current) => ({ ...current, [key]: value }));
  }

  function restoreIdentityDefaults() {
    const defaults = defaultConfig().ad;
    setAd((current) => ({
      ...current,
      whoChangePassword: defaults.whoChangePassword,
      mailAttributes: defaults.mailAttributes,
      adForceUnlock: defaults.adForceUnlock,
      allowExpiredPassword: defaults.allowExpiredPassword,
    }));
  }

  function validateAd(): string | null {
    const url = ad.urls.find((value) => value.trim()) ?? "";
    const hasPassword = data.secretStatus.adBindPassword || Boolean(bindPassword.trim());

    // 先按页面顺序检查全部必填项，再校验需要满足格式或范围规则的字段。
    if (!url) return "域控地址不能为空";
    if (!ad.baseDN.trim()) return "Base DN 不能为空";
    if (!ad.bindDN.trim()) return "服务账号 DN 不能为空";
    if (!hasPassword) return "服务账号密码不能为空";
    if (!ad.userFilter.trim()) return "用户过滤器不能为空";

    if (!/^ldaps?:\/\//i.test(url)) {
      return "域控地址必须以 ldap:// 或 ldaps:// 开头";
    }
    if (!ad.userFilter.includes("{login}")) return "用户过滤器必须包含 {login} 占位符";
    if (!Number.isFinite(ad.timeoutSeconds) || ad.timeoutSeconds < 3 || ad.timeoutSeconds > 60) {
      return "超时需为 3-60 秒";
    }
    return null;
  }

  async function handleSave(target: "ad" | "identity") {
    const validationError = validateAd();
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setBusy(target);
    try {
      const result = await saveAdminSection(
        "ad",
        { ...ad, ...(bindPassword ? { bindPassword } : {}) },
        data.versions.ad,
      );
      onSaved({
        ...data,
        versions: { ...data.versions, ad: result.version },
        config: { ...data.config, ad },
        secretStatus: {
          ...data.secretStatus,
          adBindPassword: data.secretStatus.adBindPassword || Boolean(bindPassword),
        },
      });
      setBindPassword("");
      toast.success("AD 配置已保存。");
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setBusy(null);
    }
  }

  async function handleTest() {
    setBusy("test");
    try {
      const result = await apiFetch<{
        matched: number;
        user: { dn: string; mail: string | null } | null;
      }>("/api/admin/ad/test", {
        method: "POST",
        body: JSON.stringify(testLogin.trim() ? { login: testLogin.trim() } : {}),
      });
      const detail = result.user
        ? `用户 DN：${result.user.dn}；邮箱：${result.user.mail ?? "未配置"}`
        : `基准条目读取成功（${result.matched} 条）`;
      toast.success(`AD 连接测试通过。${detail}`);
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setBusy(null);
    }
  }

  const savedAdConfigured = Boolean(
    data.config.ad.urls.some((url) => url.trim()) &&
    data.config.ad.baseDN.trim() &&
    data.config.ad.userFilter.includes("{login}") &&
    data.config.ad.bindDN.trim() &&
    data.secretStatus.adBindPassword,
  );

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <ServerCog className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-foreground">域控连接</h2>
              <p className="mt-1 text-sm text-muted">
                建议使用 LDAPS 636；AD 密码写入必须走加密连接，ldap://389 需启用 StartTLS。
              </p>
            </div>
          </div>
          <Badge tone={savedAdConfigured ? "green" : "slate"}>
            {savedAdConfigured ? "已配置" : "未配置"}
          </Badge>
        </div>

        <CardContent className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="域控地址" htmlFor="domainUrl" requiredMark>
              <Input
                id="domainUrl"
                value={ad.urls[0] ?? ""}
                onChange={(event) => update("urls", event.target.value ? [event.target.value] : [])}
                placeholder="ldaps://dc.company.local:636"
              />
            </Field>

            <Field label="Base DN" htmlFor="baseDN" requiredMark>
              <Input
                id="baseDN"
                value={ad.baseDN}
                onChange={(event) => update("baseDN", event.target.value)}
                placeholder="DC=company,DC=local"
              />
            </Field>

            <Field label="服务账号 DN" htmlFor="bindDN" requiredMark>
              <Input
                id="bindDN"
                value={ad.bindDN}
                onChange={(event) => update("bindDN", event.target.value)}
                placeholder="CN=svc,OU=Service,DC=company,DC=local"
              />
            </Field>

            <Field label="服务账号密码" htmlFor="bindPassword" requiredMark>
              <PasswordInput
                id="bindPassword"
                autoComplete="new-password"
                value={bindPassword}
                onChange={(event) => setBindPassword(event.target.value)}
                placeholder={
                  data.secretStatus.adBindPassword ? "已配置，留空则不修改" : "请输入服务账号密码"
                }
              />
            </Field>

            <Field
              label="用户过滤器"
              htmlFor="userFilter"
              hint="使用 {login} 作为用户名占位符"
              requiredMark
            >
              <Input
                id="userFilter"
                value={ad.userFilter}
                onChange={(event) => update("userFilter", event.target.value)}
                placeholder="(sAMAccountName={login})"
              />
            </Field>

            <Field label="超时（秒）" htmlFor="timeoutSeconds">
              <Input
                id="timeoutSeconds"
                type="number"
                min={3}
                max={60}
                value={ad.timeoutSeconds}
                onChange={(event) => update("timeoutSeconds", Number(event.target.value))}
              />
            </Field>
          </div>

          <Field
            label="CA 证书 PEM（可选）"
            htmlFor="caCert"
            hint="内部 CA 或域控自签名证书；留空则使用系统信任库"
          >
            <Textarea
              id="caCert"
              rows={5}
              value={ad.caCert ?? ""}
              onChange={(event) => update("caCert", event.target.value || null)}
              placeholder="-----BEGIN CERTIFICATE-----"
              className="font-mono text-xs"
            />
          </Field>

          <div className="grid gap-2 sm:grid-cols-3">
            <ToggleRow
              label="校验 LDAPS 证书"
              description="生产环境建议保持开启"
              checked={ad.rejectUnauthorized}
              onChange={(value) => update("rejectUnauthorized", value)}
            />
            <ToggleRow
              label="使用 StartTLS"
              description="389 端口升级加密"
              checked={ad.startTLS}
              onChange={(value) => update("startTLS", value)}
            />
            <ToggleRow
              label="兼容旧版 TLS"
              description="允许 TLS 1.0/1.1"
              checked={ad.allowLegacyTLS}
              onChange={(value) => update("allowLegacyTLS", value)}
            />
          </div>

          {ad.allowLegacyTLS ? (
            <Alert variant="warning">
              已允许 TLS 1.0/1.1。仅在域控无法启用 TLS 1.2
              时使用，会降低连接安全性；如非必要请保持关闭。
            </Alert>
          ) : null}

          <Field
            label="测试用户登录名（可选）"
            htmlFor="testLogin"
            hint="留空时仅测试服务账号与 Base DN；填写后验证用户查询与邮箱读取"
          >
            <Input
              id="testLogin"
              value={testLogin}
              onChange={(event) => setTestLogin(event.target.value)}
              placeholder="例如 zhangsan"
            />
          </Field>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-5">
            <Button
              variant="secondary"
              loading={busy === "test"}
              disabled={!savedAdConfigured}
              onClick={handleTest}
            >
              <Send className="size-4" />
              测试 AD 连接
            </Button>
            <Button loading={busy === "ad"} onClick={() => void handleSave("ad")}>
              <Save className="size-4" />
              保存配置
            </Button>
          </div>
          <p className="text-right text-xs text-muted">
            测试使用已保存的配置，请先保存再测试；测试结果会写入审计日志。
          </p>
        </CardContent>
      </Card>

      <aside className="xl:sticky xl:top-20 xl:self-start">
        <Card>
          <CardHeader
            title="搜索与写入身份"
            description="控制写入身份、过期/首次改密与账号锁定处理"
          />
          <CardContent className="space-y-5">
            <Field label="修改密码写入身份">
              <SelectMenu
                ariaLabel="修改密码写入身份"
                value={ad.whoChangePassword}
                onChange={(value) =>
                  update("whoChangePassword", value as AdConfig["whoChangePassword"])
                }
                options={[
                  { value: "manager", label: "服务账号（管理员重置语义）" },
                  { value: "user", label: "用户自己" },
                ]}
                className="h-10 w-full"
              />
            </Field>

            <Field
              label="邮箱属性优先级"
              htmlFor="mailAttributes"
              hint="逗号分隔，例如 mail, proxyAddresses"
            >
              <Input
                id="mailAttributes"
                value={ad.mailAttributes.join(", ")}
                onChange={(event) =>
                  update(
                    "mailAttributes",
                    event.target.value
                      .split(",")
                      .map((value) => value.trim())
                      .filter(Boolean),
                  )
                }
              />
            </Field>

            <div className="space-y-3">
              <ToggleRow
                label="改密/重置后解锁账号"
                description="修改密码或邮件重置后解除锁定，需要写权限"
                checked={ad.adForceUnlock}
                onChange={(value) => update("adForceUnlock", value)}
              />
              <ToggleRow
                label="允许过期密码改密"
                description="覆盖首次登录改密与密码过期"
                checked={ad.allowExpiredPassword}
                onChange={(value) => update("allowExpiredPassword", value)}
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-5">
              <Tooltip content="恢复该卡片的默认配置，保存后生效" side="top">
                <Button variant="secondary" onClick={restoreIdentityDefaults}>
                  <RotateCcw className="size-4" />
                  恢复默认
                </Button>
              </Tooltip>
              <Button loading={busy === "identity"} onClick={() => void handleSave("identity")}>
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
