/** 管理后台访问相关环境变量。 */

/** 是否在公开页面显示管理入口；仅 true（大小写不敏感）视为开启，默认关闭。 */
export function getAdminEntryPublic(): boolean {
  return (process.env.SSP_ADMIN_ENTRY_PUBLIC ?? "").trim().toLowerCase() === "true";
}
