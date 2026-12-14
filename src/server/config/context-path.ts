import { normalizeAdminContextPath } from "@/lib/admin-path";

/** 管理后台访问相关环境变量。 */

/** 管理后台访问前缀，来自 SSP_CONTEXT_PATH，默认 /admin。 */
export function getAdminContextPath(): string {
  return normalizeAdminContextPath(process.env.SSP_CONTEXT_PATH);
}

/** 是否在公开页面显示管理入口；仅 true（大小写不敏感）视为开启，默认关闭。 */
export function getAdminEntryPublic(): boolean {
  return (process.env.SSP_ADMIN_ENTRY_PUBLIC ?? "").trim().toLowerCase() === "true";
}
