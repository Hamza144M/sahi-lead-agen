import { NextRequest, NextResponse } from "next/server";
import { checkCron } from "@/lib/cron";
import { enrichBatch } from "@/lib/discovery";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Nightly: analyse websites/Facebook and score leads that have not been scored yet. */
export async function GET(req: NextRequest) {
  const denied = checkCron(req);
  if (denied) return denied;
  return NextResponse.json(await enrichBatch(Number(process.env.CRON_ENRICH_PER_RUN ?? 15)));
}
