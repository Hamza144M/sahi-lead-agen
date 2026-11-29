import { z } from "zod";
import type { Channel, KnowledgeDoc, Lead } from "@prisma/client";
import { AGENCY, TRACK_RECORD, resultsPageUrl } from "./config";
import { claudeConfigured, claudeJSON } from "./claude";
import { retrieveForLead } from "./knowledge";
import { prisma } from "./prisma";

const DraftSchema = z.object({
  subject: z.string().describe("Email subject line (short). Empty string for WhatsApp/Messenger."),
  body: z.string().describe("The outreach message, ready to send"),
  caseStudyTitles: z.array(z.string()).describe("Titles of the knowledge-base documents you cited, exactly as given"),
});

const CHANNEL_RULES: Record<Channel, string> = {
  WHATSAPP: "WhatsApp message: 90-150 words, short paragraphs, friendly and direct, max 2 emojis, no markdown.",
  MESSENGER: "Facebook Messenger message: 60-120 words, conversational, no markdown.",
  EMAIL: "Email: 120-200 words with a clear subject line, plain text, sign-off with full contact details.",
};

/**
 * Generate a personalised outreach draft for a lead using the knowledge base.
 * Drafts are ALWAYS saved with status DRAFT; nothing is sent from here.
 */
export async function generateDraft(lead: Lead, channel: Channel, actor?: string) {
  const docs = await retrieveForLead(lead, 5);
  const draft = claudeConfigured() ? await aiDraft(lead, channel, docs) : templateDraft(lead, channel, docs);
  return saveDraft(lead, channel, docs, draft, actor);
}

type Draft = z.infer<typeof DraftSchema>;

async function saveDraft(lead: Lead, channel: Channel, docs: KnowledgeDoc[], draft: Draft, actor?: string) {
  const cited = docs.filter((d) => draft.caseStudyTitles.includes(d.title)).map((d) => d.id);
  const message = await prisma.outreachMessage.create({
    data: {
      leadId: lead.id,
      channel,
      subject: channel === "EMAIL" ? draft.subject || `Free marketing audit for ${lead.businessName}` : null,
      body: draft.body,
      status: "DRAFT",
      caseStudyIds: cited,
    },
  });
  await prisma.outreachLog.create({
    data: { leadId: lead.id, messageId: message.id, action: "drafted", channel, actor: actor ?? "ai" },
  });
  return message;
}

/**
 * Free mode: a personalised template built from the lead's data and the best-matching
 * knowledge-base document. Uses only facts we have, so nothing is invented.
 */
export function templateDraft(lead: Lead, channel: Channel, docs: KnowledgeDoc[]): Draft {
  const malaysia = !lead.country || lead.country === "MY";
  const trade = malaysia ? "aircond" : "air conditioning";
  const greeting = lead.ownerName ? `Hi ${lead.ownerName.split(" ")[0]}` : `Hi ${lead.businessName} team`;

  let seen: string;
  if (lead.facebookUrl && lead.fbPostsPerMonth != null && lead.fbPostsPerMonth < 4) {
    seen = `I came across ${lead.businessName}'s Facebook Page and noticed it hasn't been posting much lately.`;
  } else if (lead.facebookUrl) {
    seen = `I came across ${lead.businessName}'s Facebook Page while looking at ${trade} services in ${lead.city ?? "your area"}.`;
  } else {
    seen = `I was looking at ${trade} services in ${lead.city ?? "your area"} and found ${lead.businessName}, but couldn't find an active Facebook Page for you.`;
  }
  if (lead.googleRating != null && lead.googleRating >= 4 && (lead.reviewCount ?? 0) >= 10) {
    seen += ` Your ${lead.googleRating}★ rating from ${lead.reviewCount} reviews shows customers trust you.`;
  }

  const idea = `One quick idea: ${pitchIdea(lead, malaysia)}`;

  const proof = docs[0];
  const experience = `I'm ${AGENCY.owner} from ${AGENCY.displayName}. ${TRACK_RECORD.line}`;
  const results = resultsPageUrl();
  const proofLine = [proof ? `A recent result: ${proof.title.replace(/\.$/, "")}.` : "", results ? `Screenshots from Ads Manager: ${results}` : ""]
    .filter(Boolean)
    .join("\n");
  const offer = `I'd like to give you a free marketing audit of your Facebook Page and online presence, with no obligation.`;
  const cta =
    channel === "WHATSAPP" ? "Can I send it to you here on WhatsApp?" : channel === "MESSENGER" ? "Can I send it to you here?" : "Would you like me to send it over? A quick reply is all I need.";
  const signoff =
    channel === "EMAIL"
      ? `Best regards,\n${AGENCY.owner}\n${AGENCY.displayName}\n${AGENCY.website}\nWhatsApp: ${AGENCY.whatsapp}`
      : `${AGENCY.owner}\n${AGENCY.displayName}`;

  const body = [`${greeting},`, seen, idea, [experience, proofLine].filter(Boolean).join("\n"), offer, cta, signoff].join("\n\n");
  return {
    subject: channel === "EMAIL" ? `Free marketing audit for ${lead.businessName}` : "",
    body,
    caseStudyTitles: proof ? [proof.title] : [],
  };
}

/** A single, specific suggestion phrased for the business owner. */
function pitchIdea(lead: Lead, malaysia: boolean): string {
  const ws = (lead.websiteSignals ?? null) as { reachable?: boolean; hasMetaPixel?: boolean; hasWhatsAppLink?: boolean } | null;
  if (!lead.facebookUrl) {
    return malaysia
      ? "a Facebook Page with local ads is one of the cheapest ways to get aircond servicing bookings in Malaysia, and you're not using it yet."
      : "a Facebook Page with local ads is one of the cheapest ways to get AC service bookings, and you're not using it yet.";
  }
  if (lead.fbPostsPerMonth == null || lead.fbPostsPerMonth < 4) {
    return "posting before-and-after cleaning videos and a monthly promo on your Page, then showing them to homeowners nearby, usually brings in steady WhatsApp bookings.";
  }
  if (ws?.reachable && !ws.hasMetaPixel) {
    return "adding the Meta Pixel to your website would let you show ads again to people who already checked your prices.";
  }
  if (!lead.website || (ws?.reachable && !ws.hasWhatsAppLink)) {
    return "a simple page with your packages and a WhatsApp button would turn more of your Facebook visitors into bookings.";
  }
  return malaysia
    ? "seasonal campaigns for chemical cleaning (hot season, Hari Raya, CNY) can fill your schedule in the busiest months."
    : "a pre-summer AC servicing campaign can fill your schedule before the busiest months.";
}

async function aiDraft(lead: Lead, channel: Channel, docs: KnowledgeDoc[]): Promise<Draft> {
  const kb = docs.length
    ? docs
        .map((d, i) => `[${i + 1}] "${d.title}" (${d.type})\nSummary: ${d.summary ?? ""}\nDetails: ${d.content.slice(0, 2500)}`)
        .join("\n\n")
    : "(The knowledge base is empty. Do not invent any case study, client name, or number. Describe experience in general terms only.)";

  const leadFacts = {
    businessName: lead.businessName,
    ownerName: lead.ownerName,
    city: lead.city,
    country: lead.country,
    category: lead.category,
    googleRating: lead.googleRating,
    reviewCount: lead.reviewCount,
    website: lead.website,
    facebookUrl: lead.facebookUrl,
    fbFollowers: lead.fbFollowers,
    fbPostsPerMonth: lead.fbPostsPerMonth,
    fbLastActiveAt: lead.fbLastActiveAt,
    latestPosts: lead.fbLatestPosts,
    aiSummary: lead.aiSummary,
    opportunities: lead.aiOpportunities,
    scores: {
      facebook: lead.facebookScore,
      marketing: lead.marketingScore,
      website: lead.websiteScore,
      growth: lead.growthScore,
    },
  };

  const draft = await claudeJSON({
    system: `You write cold outreach for ${AGENCY.name}, owned by ${AGENCY.owner}. The agency runs Facebook/Instagram ads and page management for air conditioning (AC/aircond/HVAC) service businesses. It is based in Malaysia and works with clients worldwide. Write in English, and use the local word for the trade (e.g. "aircond" in Malaysia, "AC" elsewhere).

Agency details:
- Website: ${AGENCY.website}
- WhatsApp: ${AGENCY.whatsapp}
- Services: ${AGENCY.services.join("; ")}
- Offer: ${AGENCY.offer}
- Verified track record (you may quote these exact figures): ${TRACK_RECORD.line}${resultsPageUrl() ? `\n- Public page with Ads Manager screenshots: ${resultsPageUrl()} (include this link once)` : ""}

Every message must, in English:
1. Greet the owner by name if known, otherwise the business by name.
2. Show you actually looked: mention their Facebook Page (or that you could not find an active one) and one specific observation from the data.
3. Name ONE concrete marketing opportunity for their business.
4. Mention ${AGENCY.owner}'s track record (the figures above) and, if helpful, ONE relevant case study from the knowledge base, using only numbers that appear there or above.
5. Offer the free audit.
6. End with a clear, low-pressure call to action (e.g. "Can I send you the audit on WhatsApp?").

Never invent statistics, clients, or results. Never claim you already ran ads for them. No pushy language, no ALL CAPS.`,
    prompt: `Channel rules: ${CHANNEL_RULES[channel]}

Lead data (JSON):
${JSON.stringify(leadFacts, null, 2)}

Knowledge base (case studies, results, testimonials):
${kb}

Write the message.`,
    schema: DraftSchema,
    effort: "medium",
    maxTokens: 6000,
  });

  return draft;
}
