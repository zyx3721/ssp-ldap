"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, RotateCcw, Save, Upload } from "lucide-react";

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
import { Modal } from "@/components/ui/modal";
import { Tooltip } from "@/components/ui/tooltip";
import { useToast } from "@/components/ui/toast";
import { defaultConfig, type BrandingConfig } from "@/server/config/schema";
import {
  saveAdminSection,
  useAdminConfig,
  type AdminConfigResponse,
} from "@/components/admin/use-admin-config";

type AssetKind = "icon" | "background";

async function uploadAsset(kind: AssetKind, file: File): Promise<string> {
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", file);

  const response = await fetch("/api/admin/branding/asset", {
    method: "POST",
    body: form,
    credentials: "same-origin",
  });

  const payload = (await response.json().catch(() => null)) as {
    ok?: boolean;
    data?: { url?: string };
    error?: { message?: string };
  } | null;

  const url = payload?.data?.url;

  if (!response.ok || !payload?.ok || !url) {
    throw new Error(payload?.error?.message ?? "上传失败，请稍后再试");
  }

  return url;
}

async function discardUploadedAssets(urls: string[]): Promise<void> {
  if (urls.length === 0) return;
  await fetch("/api/admin/branding/asset", {
    method: "DELETE",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ urls }),
  }).catch(() => undefined);
}

export function BrandingSettings() {
  const { data, setData, loading, error } = useAdminConfig();

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
        <Spinner /> 正在读取配置…
      </div>
    );
  }

  if (!data) {
    return <Alert variant="error">{error ?? "配置加载失败"}</Alert>;
  }

  return <BrandingForm data={data} onSaved={setData} />;
}

function BrandingForm({
  data,
  onSaved,
}: {
  data: AdminConfigResponse;
  onSaved: (data: AdminConfigResponse) => void;
}) {
  const [branding, setBranding] = useState<BrandingConfig>(data.config.branding);
  const [saving, setSaving] = useState<"info" | "assets" | null>(null);
  const [pendingAssets, setPendingAssets] = useState<{
    icon: File | null;
    background: File | null;
  }>({ icon: null, background: null });
  const [previewUrls, setPreviewUrls] = useState<{
    icon?: string;
    background?: string;
  }>({});
  const previewUrlsRef = useRef<{ icon?: string; background?: string }>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const toast = useToast();

  useEffect(
    () => () => {
      for (const url of Object.values(previewUrlsRef.current)) {
        if (url) URL.revokeObjectURL(url);
      }
    },
    [],
  );

  function update<K extends keyof BrandingConfig>(key: K, value: BrandingConfig[K]) {
    setBranding((current) => ({ ...current, [key]: value }));
  }

  function setPendingAsset(kind: AssetKind, file: File) {
    const previous = previewUrlsRef.current[kind];
    if (previous) URL.revokeObjectURL(previous);
    const preview = URL.createObjectURL(file);
    previewUrlsRef.current = { ...previewUrlsRef.current, [kind]: preview };
    setPreviewUrls((current) => ({ ...current, [kind]: preview }));
    setPendingAssets((current) => ({ ...current, [kind]: file }));
  }

  function clearPendingAsset(kind: AssetKind) {
    const previous = previewUrlsRef.current[kind];
    if (previous) URL.revokeObjectURL(previous);
    const next = { ...previewUrlsRef.current };
    delete next[kind];
    previewUrlsRef.current = next;
    setPreviewUrls((current) => {
      const copy = { ...current };
      delete copy[kind];
      return copy;
    });
    setPendingAssets((current) => ({ ...current, [kind]: null }));
  }

  function clearAllPendingAssets() {
    clearPendingAsset("icon");
    clearPendingAsset("background");
  }

  function restoreInfoDefaults() {
    const defaults = defaultConfig().branding;
    setBranding((current) => ({
      ...current,
      appName: defaults.appName,
      footerText: defaults.footerText,
    }));
  }

  function restoreAssetDefaults() {
    const defaults = defaultConfig().branding;
    clearAllPendingAssets();
    setBranding((current) => ({
      ...current,
      iconUrl: defaults.iconUrl,
      backgroundUrl: defaults.backgroundUrl,
      backgroundOpacity: defaults.backgroundOpacity,
    }));
  }

  async function handleSave(target: "info" | "assets") {
    if (!branding.appName.trim()) {
      toast.error("站点名称不能为空");
      return;
    }

    setSaving(target);
    const uploadedUrls: string[] = [];
    try {
      let nextBranding = branding;
      if (target === "assets") {
        if (pendingAssets.icon) {
          const url = await uploadAsset("icon", pendingAssets.icon);
          uploadedUrls.push(url);
          nextBranding = { ...nextBranding, iconUrl: url };
        }
        if (pendingAssets.background) {
          const url = await uploadAsset("background", pendingAssets.background);
          uploadedUrls.push(url);
          nextBranding = { ...nextBranding, backgroundUrl: url };
        }
      }

      const result = await saveAdminSection("branding", nextBranding, data.versions.branding);
      onSaved({
        ...data,
        versions: { ...data.versions, branding: result.version },
        config: { ...data.config, branding: nextBranding },
      });
      setBranding(nextBranding);
      if (target === "assets") clearAllPendingAssets();
      toast.success("站点信息已保存。");
    } catch (requestError) {
      if (uploadedUrls.length > 0) void discardUploadedAssets(uploadedUrls);
      toast.error(errorMessage(requestError));
    } finally {
      setSaving(null);
    }
  }

  const iconPreview = previewUrls.icon ?? (branding.iconUrl || "/default-icon.svg");
  const backgroundPreview = previewUrls.background ?? branding.backgroundUrl;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="站点信息"
          description="用于公开页面标题、页脚与邮件模板中的 {appName} 占位符。"
        />
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="站点名称" htmlFor="appName" requiredMark>
              <Input
                id="appName"
                value={branding.appName}
                onChange={(event) => update("appName", event.target.value)}
                placeholder="SSP LDAP 自助密码服务"
              />
            </Field>
            <Field label="页脚说明" htmlFor="footerText">
              <Input
                id="footerText"
                value={branding.footerText}
                onChange={(event) => update("footerText", event.target.value)}
                placeholder="请妥善保管您的密码，不要与他人共享。"
              />
            </Field>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Tooltip content="恢复该卡片的默认配置，保存后生效" side="top">
              <Button variant="secondary" onClick={restoreInfoDefaults}>
                <RotateCcw className="size-4" />
                恢复默认
              </Button>
            </Tooltip>
            <Button loading={saving === "info"} onClick={() => void handleSave("info")}>
              <Save className="size-4" />
              保存
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="图标与背景"
          description="图标同时用于浏览器标签页和页面左上角；背景图用于公开页面。选择图片后仅本地预览，点击保存后才上传。"
        />
        <CardContent className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">站点图标</p>
              <div className="flex flex-wrap items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={iconPreview}
                  alt="站点图标预览"
                  className="size-14 rounded-2xl border border-slate-200 bg-white object-contain p-1 shadow-sm"
                />
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium text-foreground transition-colors hover:bg-surface-muted">
                    <Upload className="size-4" />
                    {pendingAssets.icon ? "已选择新图标" : "上传图标"}
                    <input
                      type="file"
                      accept="image/svg+xml,image/png,image/x-icon,image/vnd.microsoft.icon"
                      className="sr-only"
                      disabled={saving !== null}
                      onChange={(event) => {
                        const input = event.currentTarget;
                        const file = input.files?.[0];
                        input.value = "";
                        if (file) setPendingAsset("icon", file);
                      }}
                    />
                  </label>
                  {branding.iconUrl || pendingAssets.icon ? (
                    <Button
                      variant="secondary"
                      disabled={saving !== null}
                      onClick={() => {
                        clearPendingAsset("icon");
                        update("iconUrl", "");
                      }}
                    >
                      恢复默认
                    </Button>
                  ) : null}
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                支持 SVG、PNG、ICO，最大 2 MB；建议使用方形图标。
              </p>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">页面背景</p>
              <div className="flex h-24 w-fit min-w-46 max-w-full items-center overflow-hidden rounded-xl border border-border bg-surface-muted p-2">
                {backgroundPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={backgroundPreview}
                    alt="背景图预览"
                    className="h-full w-auto max-w-full object-contain"
                  />
                ) : (
                  <span className="w-full px-2 text-center text-xs text-slate-400 dark:text-slate-500">
                    未上传背景图
                  </span>
                )}
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">背景透明度</span>
                  <span className="font-medium tabular-nums text-slate-600 dark:text-slate-300">
                    {branding.backgroundOpacity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={branding.backgroundOpacity}
                  onChange={(event) => update("backgroundOpacity", Number(event.target.value))}
                  aria-label="背景透明度，0% 完全透明，100% 完全不透明"
                  className="range-slider w-full"
                  style={{
                    background: `linear-gradient(to right, var(--primary) ${branding.backgroundOpacity}%, var(--surface-muted) ${branding.backgroundOpacity}%)`,
                  }}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium text-foreground transition-colors hover:bg-surface-muted">
                  <Upload className="size-4" />
                  {pendingAssets.background ? "已选择新背景" : "上传背景图"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/svg+xml"
                    className="sr-only"
                    disabled={saving !== null}
                    onChange={(event) => {
                      const input = event.currentTarget;
                      const file = input.files?.[0];
                      input.value = "";
                      if (file) setPendingAsset("background", file);
                    }}
                  />
                </label>
                <Button
                  variant="secondary"
                  disabled={!backgroundPreview}
                  onClick={() => setPreviewOpen(true)}
                >
                  <Eye className="size-4" />
                  预览背景图
                </Button>
                {branding.backgroundUrl || pendingAssets.background ? (
                  <Button
                    variant="secondary"
                    disabled={saving !== null}
                    onClick={() => {
                      clearPendingAsset("background");
                      update("backgroundUrl", "");
                    }}
                  >
                    移除背景图
                  </Button>
                ) : null}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                支持 JPG、PNG、WebP、SVG，最大 8 MB；建议使用横向图片。
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-5">
            <Tooltip content="恢复该卡片的默认配置，保存后生效" side="top">
              <Button variant="secondary" onClick={restoreAssetDefaults}>
                <RotateCcw className="size-4" />
                恢复默认
              </Button>
            </Tooltip>
            <Button loading={saving === "assets"} onClick={() => void handleSave("assets")}>
              <Save className="size-4" />
              保存
            </Button>
          </div>
        </CardContent>
      </Card>

      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="背景图预览" size="xl">
        {backgroundPreview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={backgroundPreview}
            alt="背景图预览"
            className="mx-auto max-h-[70dvh] w-auto max-w-full rounded-lg object-contain"
          />
        ) : null}
      </Modal>
    </div>
  );
}
