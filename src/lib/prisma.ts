import { PrismaClient } from "@prisma/client";

/**
 * Supabase's transaction pooler (port 6543) needs `pgbouncer=true`, otherwise Prisma's
 * prepared statements collide and pages fail at random. Add it if the URL is missing it.
 */
export function runtimeDatabaseUrl(raw = process.env.DATABASE_URL): string | undefined {
  if (!raw) return raw;
  const url = raw.trim().replace(/^["']|["']$/g, "");
  if (!/:6543\//.test(url)) return url;
  const extra = [!/[?&]pgbouncer=/.test(url) && "pgbouncer=true", !/[?&]connection_limit=/.test(url) && "connection_limit=1"].filter(Boolean);
  if (!extra.length) return url;
  return url + (url.includes("?") ? "&" : "?") + extra.join("&");
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasourceUrl: runtimeDatabaseUrl(),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
