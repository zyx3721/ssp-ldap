import "server-only";

import { mkdirSync } from "node:fs";

import { PrismaClient } from "@/generated/prisma";
import { resolveDatabaseLocation } from "@/server/config/database-path";

const database = resolveDatabaseLocation();
mkdirSync(database.dataDir, { recursive: true, mode: 0o700 });
process.env.DATABASE_URL = database.databaseUrl;

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
