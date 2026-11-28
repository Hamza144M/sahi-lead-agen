import { PrismaClient } from "@prisma/client";

/**
 * Supabase's transaction pooler (port 6543) needs `pgbouncer=true`, or Prisma's prepared
 * statements collide. A pool of 1 connection also makes pages that run several queries at
 * once time out ("Timed out fetching a new connection"), so we use at least 5 connections
 * and wait up to 20 s for one.
 */
export function runtimeDatabaseUrl(raw = process.env.DATABASE_URL): string | undefined {
  if (!raw) return raw;
  const url = raw.trim().replace(/^["']|["']$/g, "");
  if (!/:6543\//.test(url)) return url;
  try {
    const u = new URL(url);
    u.searchParams.set("pgbouncer", "true");
    const limit = Number(u.searchParams.get("connection_limit") ?? 0);
    if (limit < 5) u.searchParams.set("connection_limit", "5");
    if (!u.searchParams.has("pool_timeout")) u.searchParams.set("pool_timeout", "20");
    return u.toString();
  } catch {
    return url;
  }
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasourceUrl: runtimeDatabaseUrl(),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
