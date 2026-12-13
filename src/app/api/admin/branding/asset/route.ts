import { randomBytes } from "node:crypto";
import path from "node:path";
import { z } from "zod";

import { requireAdmin } from "@/server/auth/admin-session";
import { prisma } from "@/server/db/client";
import { readJson } from "@/server/http/body";
import { Errors } from "@/server/http/errors";
import { assertSameOrigin } from "@/server/http/origin";
import { getClientIp } from "@/server/http/request-ip";
import { ok, withApi } from "@/server/http/response";
import { audit } from "@/server/services/audit";
import { deleteBrandingAssets } from "@/server/services/branding-assets";

export const runtime = "nodejs";

const MAX_ICON_BYTES = 2 * 1024 * 1024;
const MAX_BACKGROUND_BYTES = 8 * 1024 * 1024;

const ICON_TYPES: Record<string, string> = {
  "image/svg+xml": ".svg",
  "image/png": ".png",
  "image/x-icon": ".ico",
  "image/vnd.microsoft.icon": ".ico",
};

const BACKGROUND_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/svg+xml": ".svg",
};

const ICON_EXTENSIONS = [".svg", ".png", ".ico"];
const BACKGROUND_EXTENSIONS = [".svg", ".png", ".jpg", ".jpeg", ".webp"];

const CONTENT_TYPE_BY_EXTENSION: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

function resolveExtension(kind: "icon" | "background", file: File): string {
  const typeMap = kind === "icon" ? ICON_TYPES : BACKGROUND_TYPES;
  const byMime = typeMap[file.type.toLowerCase()];
  if (byMime) return byMime;

  const nameExtension = path.extname(file.name).toLowerCase();
  const allowed = kind === "icon" ? ICON_EXTENSIONS : BACKGROUND_EXTENSIONS;
  if (allowed.includes(nameExtension)) {
    return nameExtension === ".jpeg" ? ".jpg" : nameExtension;
  }

  throw Errors.badRequest(
    kind === "icon" ? "图标仅支持 SVG、PNG 或 ICO" : "背景图仅支持 JPG、PNG、WebP 或 SVG",
  );
}

export async function POST(request: Request) {
  return withApi(async () => {
    await requireAdmin();
    assertSameOrigin(request);

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw Errors.badRequest("请求格式不正确，请使用表单上传");
    }

    const rawKind = form.get("kind");
    const kind = rawKind === "icon" || rawKind === "background" ? rawKind : null;
    if (!kind) {
      throw Errors.badRequest("未知资源类型");
    }

    const file = form.get("file");
    if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
      throw Errors.badRequest("请选择要上传的图片");
    }
    if (file.size <= 0) {
      throw Errors.badRequest("文件为空");
    }

    const maxBytes = kind === "icon" ? MAX_ICON_BYTES : MAX_BACKGROUND_BYTES;
    if (file.size > maxBytes) {
      throw Errors.badRequest(`文件不能超过 ${Math.round(maxBytes / 1024 / 1024)} MB`);
    }

    const extension = resolveExtension(kind, file);
    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.byteLength > maxBytes) {
      throw Errors.badRequest(`文件不能超过 ${Math.round(maxBytes / 1024 / 1024)} MB`);
    }

    const id = `${randomBytes(16).toString("hex")}${extension}`;
    const mime = file.type || CONTENT_TYPE_BY_EXTENSION[extension] || "application/octet-stream";

    await prisma.brandingAsset.create({
      data: {
        id,
        kind,
        mime,
        size: buffer.byteLength,
        data: new Uint8Array(buffer),
      },
    });

    await audit({
      action: "admin.asset_upload",
      result: "success",
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? undefined,
      detail: { kind, mime, size: file.size },
    });

    return ok({ url: `/api/branding/asset/${id}` });
  });
}

const deleteSchema = z.object({
  urls: z.array(z.string().max(512)).min(1).max(4),
});

/** 清理保存失败时已上传但未写入配置的临时资源。 */
export async function DELETE(request: Request) {
  return withApi(async () => {
    await requireAdmin();
    assertSameOrigin(request);

    const body = deleteSchema.parse(await readJson(request));
    const deleted = await deleteBrandingAssets(body.urls);
    return ok({ deleted });
  });
}
