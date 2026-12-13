import "server-only";

import { getRuntimeConfig } from "@/server/config/store";
import { cleanupAuditLogs } from "@/server/services/audit";

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

type SchedulerGlobal = typeof globalThis & {
  __sspAuditCleanupStarted?: boolean;
};

/**
 * 应用内审计巡检：启动补跑一次，之后每小时按最新保留天数清理。
 * 保存保留天数时仍由配置接口立即清理，这里只负责持续兜底。
 */
export function startAuditCleanupScheduler(): void {
  const schedulerGlobal = globalThis as SchedulerGlobal;
  if (schedulerGlobal.__sspAuditCleanupStarted) return;
  schedulerGlobal.__sspAuditCleanupStarted = true;

  let running = false;

  const run = async () => {
    if (running) return;
    running = true;
    try {
      const { config } = await getRuntimeConfig();
      const retentionDays = config.security.auditRetentionDays;
      if (retentionDays <= 0) return;

      const deleted = await cleanupAuditLogs(retentionDays);
      if (deleted > 0) {
        console.info(`[audit] 自动清理 ${deleted} 条超过 ${retentionDays} 天的日志`);
      }
    } catch (error) {
      console.error("[audit] 自动清理失败", error);
    } finally {
      running = false;
    }
  };

  void run();
  const timer = setInterval(() => void run(), CLEANUP_INTERVAL_MS);
  (timer as { unref?: () => void }).unref?.();
}
