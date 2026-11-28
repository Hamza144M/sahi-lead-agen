import { z } from "zod";
import type { Channel, Lead } from "@prisma/client";
import { AGENCY } from "./config";
import { claudeJSON } from "./claude";
import { retrieveForLead } from "./knowledge";
import { prisma } from "./prisma";

const DraftSchema = z.object({
  subject: z.string().describe("Email subject line (short). Empty string for WhatsApp/Messenger."),
  body: z.string().describe("The outreach message, ready to send"),
  caseStudyTitles: z.array(z.string()).describe("Titles of the knowledge-base documents you cited, exactly as given"),
});

const CHANNEL_RULES: Record<Channel, string> = {
  WHATSAPP: "WhatsApp message: 80-140 words, short paragraphs, friendly and direct, max 2 emojis, no markdown.",
  MESSENGER: "Facebook Messenger message: 60-120 words, conversational, no markdown.",
  EMAIL: "Email: 120-200 words with a clear subject line, plain text, sign-off with full contact details.",
};

/**
 * Generate a personalised outreach draft for a lead using the knowledge base.
 * Drafts are ALWAYS saved with status DRAFT; nothing is sent from here.
 */
export async function generateDraft(lead: Lead, channel: Channel, actor?: string) {
  const docs = await retrieveForLead(lead, 5);
  const kb = docs.length
    ? docs
        .map((d, i) => `[${i + 1}] "${d.title}" (${d.type})\nSummary: ${d.summary ?? ""}\nDetails: ${d.content.slice(0, 2500)}`)
        .join("\n\n")
    : "(The knowledge base is empty. Do not invent any case study, client name, or number. Describe experience in general terms only.)";

  const leadFacts = {
    businessName: lead.businessName,
    ownerName: lead.ownerName,
    city: lead.city,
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
    system: `You write cold outreach for ${AGENCY.name}, owned by ${AGENCY.owner}. The agency runs Facebook/Instagram ads and page management for aircond (air conditioning) service businesses in Malaysia.

Agency details:
- Website: ${AGENCY.website}
- WhatsApp: ${AGENCY.whatsapp}
- Services: ${AGENCY.services.join("; ")}
- Offer: ${AGENCY.offer}

Every message must, in English:
1. Greet the owner by name if known, otherwise the business by name.
2. Show you actually looked: mention their Facebook Page (or that you could not find an active one) and one specific observation from the data.
3. Name ONE concrete marketing opportunity for their business.
4. Mention ${AGENCY.owner}'s experience and cite ONE relevant case study or result from the knowledge base, using only numbers that appear there.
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
