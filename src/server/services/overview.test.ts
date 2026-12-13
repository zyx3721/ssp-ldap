import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/server/db/client";
import { getOverviewStats } from "@/server/services/overview";

beforeEach(async () => {
  await prisma.auditLog.deleteMany();
});

describe("overview stats", () => {
  it("统计今日操作与最近 7 天趋势", async () => {
    const now = new Date();
    const old = new Date(now);
    old.setDate(old.getDate() - 10);

    await prisma.auditLog.createMany({
      data: [
        { action: "password.change", result: "success", createdAt: now },
        { action: "password.change", result: "failure", createdAt: now },
        { action: "password.reset_request", result: "success", createdAt: now },
        { action: "password.reset", result: "success", createdAt: now },
        { action: "admin.login", result: "failure", createdAt: now },
        { action: "password.change", result: "success", createdAt: old },
      ],
    });

    const stats = await getOverviewStats();

    expect(stats.trend).toHaveLength(7);
    expect(stats.today.changes).toBe(1);
    expect(stats.today.requests).toBe(1);
    expect(stats.today.resets).toBe(1);
    expect(stats.today.failures).toBe(2);
    expect(stats.changes7d).toBe(1);
    expect(stats.resets7d).toBe(1);
  });
});
