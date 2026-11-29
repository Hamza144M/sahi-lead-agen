import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { defaultSourceId, getSource } from "./sources";
import { analyseWebsite } from "./sources/website";
import { fetchFacebookPage } from "./sources/facebook";
import { scoreLead } from "./scoring";
import { QUALIFIED_THRESHOLD, TARGET_CITIES, TARGET_KEYWORDS } from "./config";

/** Step 1: search a source for one keyword in one city and upsert results into the CRM. */
export async function runDiscovery(keyword: string, city: string, sourceId = defaultSourceId(), maxResults = 60) {
  const source = getSource(sourceId);
  if (!source) throw new Error(`Unknown source ${sourceId}`);
  const run = await prisma.discoveryRun.create({ data: { keyword, city, source: source.id } });
  try {
    const found = await source.search(keyword, city, { maxResults });
    let created = 0;
    let updated = 0;
    for (const b of found) {
      // Only refresh listing data; never overwrite CRM fields the user edits.
      const listing = {
        businessName: b.businessName,
        phone: b.phone,
        website: b.website,
        address: b.address,
        city: b.city,
        country: b.country,
        googleRating: b.googleRating,
        reviewCount: b.reviewCount,
        googleMapsUrl: b.googleMapsUrl,
        category: b.category,
      };
      const existing = b.placeId
        ? await prisma.lead.findUnique({ where: { placeId: b.placeId }, select: { id: true } })
        : await prisma.lead.findFirst({ where: { businessName: b.businessName, address: b.address }, select: { id: true } });
      if (existing) {
        await prisma.lead.update({ where: { id: existing.id }, data: stripEmpty(listing) });
        updated++;
      } else {
        await prisma.lead.create({
          data: { ...listing, email: b.email, facebookUrl: b.facebookUrl, placeId: b.placeId, source: b.source, searchKeyword: keyword },
        });
        created++;
      }
    }
    return prisma.discoveryRun.update({
      where: { id: run.id },
      data: { status: "done", found: found.length, created, updated, finishedAt: new Date() },
    });
  } catch (e) {
    await prisma.discoveryRun.update({
      where: { id: run.id },
      data: { status: "failed", error: e instanceof Error ? e.message : String(e), finishedAt: new Date() },
    });
    throw e;
  }
}

/** Steps 2 + 3: website & Facebook enrichment, then AI scoring. */
export async function enrichLead(leadId: string) {
  let lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId } });
  const data: Prisma.LeadUpdateInput = {};

  if (lead.website) {
    const ws = await analyseWebsite(lead.website).catch(() => null);
    if (ws) {
      data.websiteSignals = ws as unknown as Prisma.InputJsonValue;
      if (!lead.email && ws.emails[0]) data.email = ws.emails[0];
      if (!lead.facebookUrl && ws.facebookUrls[0]) data.facebookUrl = ws.facebookUrls[0];
      if (!lead.ownerName && ws.ownerHints[0]) data.ownerName = ws.ownerHints[0];
    }
  }

  const fbUrl = (data.facebookUrl as string | undefined) ?? lead.facebookUrl;
  if (fbUrl) {
    const fb = await fetchFacebookPage(fbUrl).catch(() => null);
    if (fb) {
      if (fb.followers != null) data.fbFollowers = fb.followers;
      if (fb.likes != null) data.fbLikes = fb.likes;
      if (fb.messenger != null) data.fbMessenger = fb.messenger;
      if (fb.lastActiveAt) data.fbLastActiveAt = fb.lastActiveAt;
      if (fb.postsPerMonth != null) data.fbPostsPerMonth = fb.postsPerMonth;
      if (fb.latestPosts) data.fbLatestPosts = fb.latestPosts as unknown as Prisma.InputJsonValue;
      data.fbCheckedAt = new Date();
    }
  }

  lead = await prisma.lead.update({ where: { id: leadId }, data });
  return rescoreLead(lead.id);
}

export async function rescoreLead(leadId: string) {
  const lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId } });
  const s = await scoreLead(lead);
  return prisma.lead.update({
    where: { id: leadId },
    data: {
      healthScore: s.healthScore,
      facebookScore: s.facebookScore,
      marketingScore: s.marketingScore,
      websiteScore: s.websiteScore,
      growthScore: s.growthScore,
      leadScore: s.leadScore,
      aiSummary: s.aiSummary,
      aiOpportunities: s.aiOpportunities,
      scoredAt: new Date(),
      ...(lead.status === "NEW" && s.leadScore >= QUALIFIED_THRESHOLD ? { status: "QUALIFIED" as const } : {}),
    },
  });
}

/** Enrich the N oldest un-scored leads. Used by the cron and the "Analyse next batch" button. */
export async function enrichBatch(limit: number) {
  const leads = await prisma.lead.findMany({ where: { scoredAt: null }, orderBy: { createdAt: "asc" }, take: limit, select: { id: true } });
  // 5 at a time so we stay within the database connection pool.
  let ok = 0;
  for (let i = 0; i < leads.length; i += 5) {
    const results = await Promise.allSettled(leads.slice(i, i + 5).map((l) => enrichLead(l.id)));
    ok += results.filter((r) => r.status === "fulfilled").length;
  }
  return { attempted: leads.length, ok };
}

/** Rotates through every keyword x city pair, picking the ones searched least recently. */
export async function nextSearchPairs(n: number) {
  const runs = await prisma.discoveryRun.findMany({ where: { status: "done" }, orderBy: { startedAt: "desc" }, take: 500 });
  const last = new Map<string, number>();
  for (const r of runs) {
    const k = `${r.keyword}|${r.city}`;
    if (!last.has(k)) last.set(k, r.startedAt.getTime()); // runs are newest-first
  }
  const pairs = TARGET_KEYWORDS.flatMap((k) => TARGET_CITIES.map((c) => ({ keyword: k as string, city: c as string })));
  return pairs.sort((a, b) => (last.get(`${a.keyword}|${a.city}`) ?? 0) - (last.get(`${b.keyword}|${b.city}`) ?? 0)).slice(0, n);
}

/** Drop undefined values so a refresh never blanks out data we already have. */
function stripEmpty<T extends Record<string, unknown>>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "")) as Partial<T>;
}
