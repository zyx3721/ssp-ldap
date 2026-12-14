/** 管理后台默认上下文路径；自定义路径生效时用于承接内部逻辑路由。 */
export const DEFAULT_ADMIN_CONTEXT_PATH = "/admin";

/**
 * 规范化管理后台上下文路径：空值回退默认路径，合并重复前导斜杠并去掉结尾斜杠。
 * 配置值必须是以 / 开头且包含后续字符的路径，否则抛出启动错误。
 */
export function normalizeAdminContextPath(raw: string | undefined | null): string {
  const value = raw?.trim() ?? "";
  if (!value) return DEFAULT_ADMIN_CONTEXT_PATH;

  const normalized = value.replace(/^\/+/, "/").replace(/\/+$/, "");
  if (!normalized.startsWith("/") || normalized.length <= 1) {
    throw new Error(
      "SSP_CONTEXT_PATH 必须是以 / 开头的路径且不能仅为 /，例如 /admin 或 /admin/admin",
    );
  }

  return normalized;
}

/** 把浏览器路径或重写后的目标路径统一为 /admin 逻辑路径，保证服务端与客户端渲染一致。 */
export function toAdminLogicalPath(pathname: string, contextPath: string): string {
  if (contextPath === DEFAULT_ADMIN_CONTEXT_PATH) return pathname;
  if (pathname === contextPath) return DEFAULT_ADMIN_CONTEXT_PATH;
  if (pathname.startsWith(`${contextPath}/`)) {
    return `${DEFAULT_ADMIN_CONTEXT_PATH}${pathname.slice(contextPath.length)}`;
  }
  return pathname;
}

/** 由逻辑路径生成对外可访问的管理后台地址。 */
export function adminHref(contextPath: string, logicalPath = ""): string {
  if (!logicalPath) return contextPath;
  return `${contextPath}${logicalPath.startsWith("/") ? logicalPath : `/${logicalPath}`}`;
}

/** 客户端从根节点 data 属性读取上下文路径，避免额外的全局变量与构建期注入。 */
export function getClientAdminContextPath(): string {
  if (typeof document === "undefined") return DEFAULT_ADMIN_CONTEXT_PATH;
  const value = document.documentElement.dataset.adminContextPath;
  return value?.startsWith("/") ? value : DEFAULT_ADMIN_CONTEXT_PATH;
}
