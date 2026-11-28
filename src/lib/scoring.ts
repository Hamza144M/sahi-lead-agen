import { z } from "zod";
import type { Lead } from "@prisma/client";
import type { WebsiteSignals } from "./sources/types";
import { clamp } from "./utils";
import { claudeConfigured, claudeJSON } from "./claude";

export interface Scores {
  healthScore: number;
  facebookScore: number;
  marketingScore: number;
  websiteScore: number;
  growthScore: number;
  leadScore: number;
  aiSummary: string;
  aiOpportunities: string[];
}

/**
 * Deterministic baseline scores. Used when Claude is not configured, and given to
 * Claude as a starting point so AI scores stay grounded in the collected data.
 */
export function heuristicScores(lead: Lead): Omit<Scores, "aiSummary" | "aiOpportunities"> {
  const ws = (lead.websiteSignals ?? null) as WebsiteSignals | null;

  // Business health: reputation and maturity on Google
  // When there is no rating (e.g. OpenStreetMap leads), judge by how established the business looks online.
  const healthScore =
    lead.googleRating != null
      ? clamp((lead.googleRating / 5) * 55 + Math.min(45, Math.log10((lead.reviewCount ?? 0) + 1) * 20))
      : clamp(30 + (lead.website ? 20 : 0) + (lead.phone ? 10 : 0) + (lead.email ? 10 : 0) + (lead.facebookUrl ? 10 : 0) + (lead.address ? 10 : 0));

  // Facebook activity
  let facebookScore = 0;
  if (lead.facebookUrl) {
    facebookScore = 20;
    const f = lead.fbFollowers ?? lead.fbLikes ?? 0;
    facebookScore += Math.min(30, Math.log10(f + 1) * 9);
    facebookScore += Math.min(30, (lead.fbPostsPerMonth ?? 0) * 4);
    if (lead.fbLastActiveAt) {
      const days = (Date.now() - new Date(lead.fbLastActiveAt).getTime()) / 86_400_000;
      facebookScore += days < 14 ? 20 : days < 60 ? 10 : 0;
    }
  }
  facebookScore = clamp(facebookScore);

  // Website quality
  let websiteScore = 0;
  if (ws?.reachable) {
    websiteScore = 25;
    if (ws.https) websiteScore += 15;
    if (ws.mobileViewport) websiteScore += 15;
    if (ws.hasWhatsAppLink) websiteScore += 10;
    if (ws.hasContactForm) websiteScore += 10;
    if (ws.wordCount > 300) websiteScore += 10;
    if ((ws.loadMs ?? 9999) < 2500) websiteScore += 15;
  }
  websiteScore = clamp(websiteScore);

  // Marketing sophistication (tracking + ads readiness)
  let marketingScore = 0;
  if (ws?.hasMetaPixel) marketingScore += 35;
  if (ws?.hasGoogleAnalytics || ws?.hasGoogleTagManager) marketingScore += 25;
  if (lead.facebookUrl) marketingScore += 15;
  if ((ws?.instagramUrls?.length ?? 0) > 0) marketingScore += 10;
  marketingScore += Math.min(15, (lead.fbPostsPerMonth ?? 0) * 2);
  marketingScore = clamp(marketingScore);

  // Growth opportunity: a real, healthy business whose marketing is weak = biggest upside for the agency
  const gap = 100 - (marketingScore * 0.5 + facebookScore * 0.3 + websiteScore * 0.2);
  const growthScore = clamp(gap * 0.7 + healthScore * 0.3);

  // Overall lead score: can they pay (health), do they need us (growth), can we reach them (contactability)
  const contactable = (lead.phone ? 40 : 0) + (lead.email ? 25 : 0) + (lead.facebookUrl ? 35 : 0);
  const leadScore = clamp(healthScore * 0.35 + growthScore * 0.45 + contactable * 0.2);

  return { healthScore, facebookScore, marketingScore, websiteScore, growthScore, leadScore };
}

const AIScoreSchema = z.object({
  healthScore: z.number().int().describe("0-100: reputation, review volume, how established the business is"),
  facebookScore: z.number().int().describe("0-100: Facebook page activity and audience"),
  marketingScore: z.number().int().describe("0-100: current marketing sophistication (ads, pixel, tracking, content)"),
  websiteScore: z.number().int().describe("0-100: website quality and conversion readiness; 0 if no website"),
  growthScore: z.number().int().describe("0-100: how much upside a marketing agency could unlock"),
  leadScore: z.number().int().describe("0-100: overall fit as a prospect for a Facebook ads agency"),
  summary: z.string().describe("2-3 sentence assessment of this business's online presence"),
  opportunities: z.array(z.string()).describe("3-5 specific, concrete marketing opportunities"),
});

/** Rule-based opportunities and summary, used in free mode (no Claude key). */
export function heuristicInsights(lead: Lead, s: ReturnType<typeof heuristicScores>) {
  const ws = (lead.websiteSignals ?? null) as WebsiteSignals | null;
  const opps: string[] = [];
  if (!lead.facebookUrl) opps.push("No Facebook Page found: set up a page and run local Facebook ads for aircond servicing.");
  else if ((lead.fbPostsPerMonth ?? 0) < 4) opps.push("Facebook Page posts rarely: a weekly content plan (before/after cleaning videos, promos) would keep them visible.");
  if (ws?.reachable && !ws.hasMetaPixel) opps.push("No Meta Pixel on the website, so they can't retarget visitors or measure ad results.");
  if (!lead.website) opps.push("No website: a simple landing page with a WhatsApp button would capture more enquiries.");
  else if (ws?.reachable && !ws.hasWhatsAppLink) opps.push("Website has no WhatsApp button: most Malaysian customers prefer to book by WhatsApp.");
  if (ws?.reachable && !ws.mobileViewport) opps.push("Website is not mobile-friendly, which loses visitors coming from Facebook ads.");
  if (lead.googleRating != null && lead.googleRating >= 4.3 && (lead.reviewCount ?? 0) >= 30)
    opps.push(`Strong reputation (${lead.googleRating}★, ${lead.reviewCount} reviews) that isn't being used in ads yet.`);
  if (opps.length < 3) opps.push("Seasonal campaigns (hot season, Hari Raya, CNY) for chemical cleaning and servicing packages.");

  const parts = [
    lead.googleRating != null ? `Rated ${lead.googleRating}★ from ${lead.reviewCount ?? 0} reviews.` : "No rating data available.",
    lead.facebookUrl ? `Facebook activity score ${s.facebookScore}/100.` : "No Facebook Page found.",
    lead.website ? `Website score ${s.websiteScore}/100.` : "No website found.",
    `Growth opportunity ${s.growthScore}/100.`,
  ];
  return { aiSummary: `${parts.join(" ")} (Rule-based analysis.)`, aiOpportunities: opps.slice(0, 5) };
}

export async function scoreLead(lead: Lead): Promise<Scores> {
  const base = heuristicScores(lead);
  if (!claudeConfigured()) return { ...base, ...heuristicInsights(lead, base) };

  const facts = {
    businessName: lead.businessName,
    city: lead.city,
    category: lead.category,
    googleRating: lead.googleRating,
    reviewCount: lead.reviewCount,
    hasPhone: Boolean(lead.phone),
    hasEmail: Boolean(lead.email),
    website: lead.website,
    websiteSignals: lead.websiteSignals,
    facebook: lead.facebookUrl
      ? {
          url: lead.facebookUrl,
          followers: lead.fbFollowers,
          likes: lead.fbLikes,
          lastActiveAt: lead.fbLastActiveAt,
          postsPerMonth: lead.fbPostsPerMonth,
          latestPosts: lead.fbLatestPosts,
        }
      : null,
    baselineScores: base,
  };

  const ai = await claudeJSON({
    system:
      "You are a lead-qualification analyst for a Malaysian digital marketing agency that sells Facebook/Instagram ads and page management to aircond (air conditioning) service businesses. Score strictly from the data given. Missing data means unknown, not bad: say so in the summary. A high lead score means: a real, reasonably healthy business that could afford an agency, with clear gaps in its marketing, and a way to contact it. Stay within ±20 of the baseline scores unless the data clearly justifies more.",
    prompt: `Score this business. Data (JSON):\n${JSON.stringify(facts, null, 2)}`,
    schema: AIScoreSchema,
    effort: "low",
    maxTokens: 4000,
  });

  return {
    healthScore: clamp(ai.healthScore),
    facebookScore: clamp(ai.facebookScore),
    marketingScore: clamp(ai.marketingScore),
    websiteScore: clamp(ai.websiteScore),
    growthScore: clamp(ai.growthScore),
    leadScore: clamp(ai.leadScore),
    aiSummary: ai.summary,
    aiOpportunities: ai.opportunities.slice(0, 5),
  };
}
