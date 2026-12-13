export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { startAuditCleanupScheduler } = await import("./server/services/audit-scheduler");
  startAuditCleanupScheduler();
}
