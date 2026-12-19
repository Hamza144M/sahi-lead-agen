import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { allowedEmails } from "@/auth.config";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Setup check for signed-in users: which settings are present and whether the
 * database is reachable. Shows no secret values.
 */
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });

  const has = (k: string) => Boolean(process.env[k]?.trim());
  const dbUrl = process.env.DATABASE_URL ?? "";
  const settings = {
    DATABASE_URL: has("DATABASE_URL") ? (dbUrl.includes(":6543") ? "set (pooler 6543)" : "set (not the 6543 pooler)") : "MISSING",
    DIRECT_URL: has("DIRECT_URL") ? "set" : "MISSING",
    AUTH_SECRET: has("AUTH_SECRET") ? "set" : "MISSING",
    AUTH_GOOGLE_ID: has("AUTH_GOOGLE_ID") ? "set" : "MISSING",
    AUTH_GOOGLE_SECRET: has("AUTH_GOOGLE_SECRET") ? "set" : "MISSING",
    ALLOWED_EMAILS: allowedEmails().length ? `${allowedEmails().length} address(es)` : "empty (anyone can sign in)",
    CRON_SECRET: has("CRON_SECRET") ? "set" : "MISSING (nightly jobs won't run)",
    ANTHROPIC_API_KEY: has("ANTHROPIC_API_KEY") ? "set (AI mode)" : "not set (free mode)",
    GOOGLE_PLACES_API_KEY: has("GOOGLE_PLACES_API_KEY") ? "set" : "not set (using OpenStreetMap)",
  };

  let database: Record<string, unknown>;
  try {
    const [leads, docs] = await Promise.all([prisma.lead.count(), prisma.knowledgeDoc.count()]);
    database = { ok: true, leads, knowledgeDocs: docs };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    database = {
      ok: false,
      error: msg.replace(/postgres(ql)?:\/\/[^\s"']+/g, "postgresql://***").slice(0, 600),
      hint: /does not exist/i.test(msg)
        ? "Tables are missing: redeploy with build command `npx prisma migrate deploy && npm run build`."
        : /authentication|password/i.test(msg)
          ? "Wrong database password in DATABASE_URL."
          : /prepared statement/i.test(msg)
            ? "Add ?pgbouncer=true to DATABASE_URL."
            : undefined,
    };
  }
  return NextResponse.json({ ok: database.ok === true, settings, database }, { status: database.ok ? 200 : 500 });
}
