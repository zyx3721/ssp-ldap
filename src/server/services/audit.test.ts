import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/server/db/client";
import {
  audit,
  cleanupAuditLogs,
  clearAuditLogs,
  flushAuditQueue,
  listAuditLogs,
  readAudit,
} from "@/server/services/audit";

beforeEach(async () => {
  await prisma.auditLog.deleteMany();
});

describe("audit service", () => {
  it("写入并按时间倒序读取审计记录", async () => {
    await audit({
      action: "password.change",
      result: "success",
      login: "alice",
      ip: "127.0.0.1",
      detail: { source: "test" },
    });
    await audit({
      action: "password.reset_request",
      result: "failure",
      login: "bob",
      ip: "10.0.0.1",
    });

    const page = await listAuditLogs({ page: 1, pageSize: 20 });
    expect(page.total).toBe(2);
    expect(page.rows[0]?.action).toBe("password.reset_request");
    expect(page.rows[0]?.result).toBe("failure");
    expect(page.rows[1]?.login).toBe("alice");
    expect(JSON.parse(page.rows[1]?.detail ?? "{}")).toEqual({ source: "test" });
  });

  it("支持动作、结果、搜索与时间范围筛选", async () => {
    await audit({
      action: "admin.login",
      result: "success",
      login: "admin",
      ip: "192.168.1.10",
    });
    await audit({
      action: "admin.login",
      result: "failure",
      login: "admin",
      ip: "192.168.1.11",
    });
    await flushAuditQueue();

    const now = new Date();
    const from = new Date(now.getTime() - 60_000);
    const to = new Date(now.getTime() + 60_000);

    const failure = await listAuditLogs({
      page: 1,
      pageSize: 20,
      action: "admin.login",
      result: "failure",
      q: "192.168",
      from,
      to,
    });
    expect(failure.total).toBe(1);
    expect(failure.rows[0]?.ip).toBe("192.168.1.11");

    const searched = await listAuditLogs({ page: 1, pageSize: 20, q: "admin" });
    expect(searched.total).toBe(2);
  });

  it("支持带空格的 JSON 详情与 User-Agent 搜索", async () => {
    await audit({
      action: "admin.config_save",
      result: "success",
      userAgent: "Mozilla/5.0 TestBrowser",
      detail: { section: "ad", fields: ["urls"] },
    });
    await flushAuditQueue();

    expect((await listAuditLogs({ q: '{"section": "ad"}' })).total).toBe(1);
    expect((await listAuditLogs({ q: '"section": "ad"' })).total).toBe(1);
    expect((await listAuditLogs({ q: "section: ad" })).total).toBe(1);
    expect((await listAuditLogs({ q: '{"section": "ad", "fields": ["urls"]}' })).total).toBe(1);
    expect((await listAuditLogs({ q: '"section": "ad", "fields": ["urls"]' })).total).toBe(1);
    expect((await listAuditLogs({ q: "TestBrowser" })).total).toBe(1);
    expect((await listAuditLogs({ q: '{"section": "ad", "reason": "missing"}' })).total).toBe(0);
  });

  it("兼容带空格或换行的历史 JSON 详情", async () => {
    await prisma.auditLog.create({
      data: {
        action: "admin.config_save",
        result: "success",
        detail: '{\n  "section": "ad",\n  "version": 10\n}',
      },
    });

    expect((await listAuditLogs({ q: '{"section": "ad"}' })).total).toBe(1);
    expect((await listAuditLogs({ q: "section: ad" })).total).toBe(1);
  });

  it("按筛选清空并保留清空动作", async () => {
    await audit({ action: "password.change", result: "success", login: "alice" });
    await audit({ action: "password.reset", result: "success", login: "bob" });
    await flushAuditQueue();

    const deleted = await clearAuditLogs({ action: "password.change" });
    expect(deleted).toBe(1);

    const remaining = await readAudit({ limit: 10 });
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.action).toBe("password.reset");
  });

  it("按保留天数清理过期审计日志", async () => {
    await prisma.auditLog.create({
      data: {
        action: "password.change",
        result: "success",
        createdAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000),
      },
    });
    await audit({ action: "admin.login", result: "success" });
    await flushAuditQueue();

    const deleted = await cleanupAuditLogs(30);
    expect(deleted).toBe(1);
    expect(await readAudit({ limit: 10 })).toHaveLength(1);
  });
});
