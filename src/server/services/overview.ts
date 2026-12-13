import "server-only";

import { prisma } from "@/server/db/client";

export type OverviewTrendPoint = {
  date: string;
  label: string;
  changes: number;
  requests: number;
  resets: number;
};

export type OverviewStats = {
  today: {
    changes: number;
    requests: number;
    resets: number;
    failures: number;
  };
  trend: OverviewTrendPoint[];
  changes7d: number;
  resets7d: number;
};

function startOfLocalDay(date: Date): Date {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

function dayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dayLabel(date: Date): string {
  return `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** 概览统计：按服务器本地自然日统计改密、重置申请与完成重置。 */
export async function getOverviewStats(): Promise<OverviewStats> {
  const todayStart = startOfLocalDay(new Date());
  const since = new Date(todayStart);
  since.setDate(since.getDate() - 6);

  const [events, todayFailures] = await Promise.all([
    prisma.auditLog.findMany({
      where: {
        action: { in: ["password.change", "password.reset_request", "password.reset"] },
        createdAt: { gte: since },
      },
      select: { action: true, result: true, createdAt: true },
    }),
    prisma.auditLog.count({
      where: { createdAt: { gte: todayStart }, result: "failure" },
    }),
  ]);

  const buckets = new Map<string, OverviewTrendPoint>();
  for (let offset = 0; offset < 7; offset += 1) {
    const day = new Date(since);
    day.setDate(since.getDate() + offset);
    buckets.set(dayKey(day), {
      date: dayKey(day),
      label: dayLabel(day),
      changes: 0,
      requests: 0,
      resets: 0,
    });
  }

  const todayKey = dayKey(todayStart);
  for (const event of events) {
    if (event.result !== "success") continue;
    const bucket = buckets.get(dayKey(event.createdAt));
    if (!bucket) continue;

    if (event.action === "password.change") bucket.changes += 1;
    if (event.action === "password.reset_request") bucket.requests += 1;
    if (event.action === "password.reset") bucket.resets += 1;
  }

  const trend = Array.from(buckets.values());
  const today = trend.find((point) => point.date === todayKey) ?? {
    date: todayKey,
    label: dayLabel(todayStart),
    changes: 0,
    requests: 0,
    resets: 0,
  };

  return {
    today: {
      changes: today.changes,
      requests: today.requests,
      resets: today.resets,
      failures: todayFailures,
    },
    trend,
    changes7d: trend.reduce((total, point) => total + point.changes, 0),
    resets7d: trend.reduce((total, point) => total + point.resets, 0),
  };
}
