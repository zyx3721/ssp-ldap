import { z } from "zod";

import { requireAdmin } from "@/server/auth/admin-session";
import { isSectionName, type BrandingConfig } from "@/server/config/schema";
import { getRuntimeConfig, saveSection } from "@/server/config/store";
import { readJson } from "@/server/http/body";
import { Errors } from "@/server/http/errors";
import { assertSameOrigin } from "@/server/http/origin";
import { getClientIp } from "@/server/http/request-ip";
import { ok, withApi } from "@/server/http/response";
import { audit, cleanupAuditLogs } from "@/server/services/audit";
import { deleteBrandingAssets } from "@/server/services/branding-assets";

export const runtime = "nodejs";

const bodySchema = z.record(z.string(), z.unknown());

export async function PUT(request: Request, context: { params: Promise<{ section: string }> }) {
  return withApi(async () => {
    await requireAdmin();
    assertSameOrigin(request);

    const { section } = await context.params;
    if (!isSectionName(section)) {
      throw Errors.badRequest("未知配置分区");
    }

    const body = bodySchema.parse(await readJson(request));
    const version = typeof body.version === "number" ? body.version : undefined;
    delete body.version;

    const before = await getRuntimeConfig();
    const currentSection = before.config[section] as Record<string, unknown>;
    const changedFields = Object.keys(currentSection).filter(
      (key) => key in body && JSON.stringify(body[key]) !== JSON.stringify(currentSection[key]),
    );
    const secretField =
      section === "ad" ? "bindPassword" : section === "smtp" ? "authPassword" : null;
    if (secretField) {
      const secretValue = body[secretField];
      const currentSecret =
        section === "ad" ? before.secrets.adBindPassword : before.secrets.smtpPassword;
      // 密码是显式输入项：只要填写就重新加密写入，不与旧密码比较。
      if (secretValue === null) {
        if (currentSecret !== undefined) changedFields.push(secretField);
      } else if (typeof secretValue === "string" && secretValue.trim().length > 0) {
        changedFields.push(secretField);
      }
    }

    if (changedFields.length === 0) {
      return ok({ version: before.versions[section] });
    }

    const result = await saveSection(section, body, version);

    let deletedAssets = 0;
    if (section === "branding") {
      const nextBranding = { ...before.config.branding, ...body } as BrandingConfig;
      const nextUrls = new Set([nextBranding.iconUrl, nextBranding.backgroundUrl]);
      const removedUrls = [
        before.config.branding.iconUrl,
        before.config.branding.backgroundUrl,
      ].filter((url): url is string => Boolean(url) && !nextUrls.has(url));
      try {
        deletedAssets = await deleteBrandingAssets(removedUrls);
      } catch (error) {
        console.error("[branding] 删除旧品牌资源失败", error);
      }
    }

    let cleanup: { deleted: number; retentionDays: number } | undefined;
    if (section === "security" && changedFields.includes("auditRetentionDays")) {
      const retentionDays = Number(body.auditRetentionDays);
      if (Number.isInteger(retentionDays) && retentionDays >= 1 && retentionDays <= 365) {
        const deleted = await cleanupAuditLogs(retentionDays);
        cleanup = { deleted, retentionDays };
      }
    }

    const cleanupPerformed = Boolean(cleanup && cleanup.deleted > 0);

    await audit({
      action: "admin.config_save",
      result: "success",
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? undefined,
      detail: {
        section,
        version: result.version,
        fields: changedFields,
        ...(deletedAssets > 0 ? { deletedAssets } : {}),
        ...(cleanupPerformed && cleanup ? { cleanup } : {}),
      },
    });

    if (cleanupPerformed && cleanup) {
      await audit({
        action: "admin.audit.cleanup",
        result: "success",
        ip: getClientIp(request),
        userAgent: request.headers.get("user-agent") ?? undefined,
        detail: { trigger: "config_save", ...cleanup },
      });
    }

    return ok({ ...result, ...(cleanup ? { cleanup } : {}) });
  });
}
