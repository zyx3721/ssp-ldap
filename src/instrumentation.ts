import { getAdminContextPath } from "@/server/config/context-path";

export async function register() {
  // 非法上下文路径直接阻止服务启动。
  getAdminContextPath();

  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { startAuditCleanupScheduler } = await import("./server/services/audit-scheduler");
  startAuditCleanupScheduler();
}
