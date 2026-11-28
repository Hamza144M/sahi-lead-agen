import { NextRequest, NextResponse } from "next/server";
import { checkCron } from "@/lib/cron";
import { nextSearchPairs, runDiscovery } from "@/lib/discovery";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Nightly: search the least-recently-searched keyword x city pairs. */
export async function GET(req: NextRequest) {
  const denied = checkCron(req);
  if (denied) return denied;
  if (!process.env.GOOGLE_PLACES_API_KEY) return NextResponse.json({ skipped: "GOOGLE_PLACES_API_KEY not set" });

  const pairs = await nextSearchPairs(Number(process.env.CRON_SEARCHES_PER_RUN ?? 4));
  const results = [];
  for (const p of pairs) {
    try {
      const run = await runDiscovery(p.keyword, p.city);
      results.push({ ...p, created: run.created, updated: run.updated });
    } catch (e) {
      results.push({ ...p, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return NextResponse.json({ results });
}
