// src/lib/server/db.ts
import { PrismaClient } from "@prisma/client";

/**
 * Prisma Client Singleton for Next.js Serverless & Route Handlers.
 * In development, hot-reloads create multiple Prisma instances if not cached on globalThis.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  nexedDbUnreachableUntil?: number;
};

export const isDatabaseConfigured = (): boolean => {
  const url =
    process.env.DATABASE_URL || process.env.POSTGRES_PRISMA_URL || process.env.POSTGRES_URL;
  return Boolean(url && url.trim().length > 0 && !url.includes("placeholder"));
};

export const isDatabaseReachable = (): boolean => {
  if (!isDatabaseConfigured()) return false;
  const until = globalForPrisma.nexedDbUnreachableUntil;
  if (until && Date.now() < until) return false;
  return true;
};

export const markDatabaseUnreachable = (err?: unknown, cooldownMs = 60_000): void => {
  const msg = err instanceof Error ? err.message : String(err || "");
  if (
    msg.includes("P1001") ||
    msg.includes("P1002") ||
    msg.includes("Can't reach database server") ||
    msg.includes("ETIMEDOUT") ||
    msg.includes("ECONNREFUSED") ||
    msg.includes("ENOTFOUND")
  ) {
    globalForPrisma.nexedDbUnreachableUntil = Date.now() + cooldownMs;
  }
};

export const prisma: PrismaClient =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
