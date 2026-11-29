"use server";

import { revalidatePath } from "next/cache";
import type { Channel, DocType, LeadStatus } from "@prisma/client";
import { requireUser } from "@/auth";
import { prisma } from "@/lib/prisma";
import { enrichBatch, enrichLead, runDiscovery } from "@/lib/discovery";
import { generateDraft } from "@/lib/messages";
import { addKnowledgeDoc } from "@/lib/knowledge";
import { LEAD_STATUSES } from "@/lib/filters";
import { claudeConfigured } from "@/lib/claude";
import { toWhatsAppNumber } from "@/lib/utils";

export type ActionResult = { ok: boolean; message: string };

function fail(e: unknown): ActionResult {
  console.error(e);
  return { ok: false, message: e instanceof Error ? e.message : "Something went wrong" };
}

const str = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: FormDataEntryValue | null) => (str(v) == null ? null : Number(str(v)));
const date = (v: FormDataEntryValue | null) => (str(v) ? new Date(str(v)!) : null);

// ---------------- Discovery ----------------

export async function discoverAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  try {
    await requireUser();
    const keyword = str(fd.get("keyword"));
    const city = str(fd.get("city"));
    if (!keyword || !city) return { ok: false, message: "Pick a business type and type a location" };
    const source = str(fd.get("source")) ?? undefined;
    const run = await runDiscovery(keyword, city, source, Number(fd.get("max") ?? 60));
    revalidatePath("/", "layout");
    return { ok: true, message: `Found ${run.found}: ${run.created} new, ${run.updated} updated.` };
  } catch (e) {
    return fail(e);
  }
}

export async function enrichBatchAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  try {
    await requireUser();
    const r = await enrichBatch(Math.min(25, Number(fd.get("limit") ?? 10)));
    revalidatePath("/", "layout");
    return { ok: true, message: r.attempted ? `Analysed ${r.ok} of ${r.attempted} leads.` : "No un-analysed leads left." };
  } catch (e) {
    return fail(e);
  }
}

export async function enrichLeadAction(id: string): Promise<ActionResult> {
  try {
    await requireUser();
    await enrichLead(id);
    revalidatePath(`/leads/${id}`);
    return { ok: true, message: "Lead re-analysed." };
  } catch (e) {
    return fail(e);
  }
}

// ---------------- CRM ----------------

export async function createLeadAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  try {
    await requireUser();
    const businessName = str(fd.get("businessName"));
    if (!businessName) return { ok: false, message: "Business name is required" };
    const lead = await prisma.lead.create({
      data: {
        businessName,
        source: "manual",
        phone: str(fd.get("phone")),
        website: str(fd.get("website")),
        facebookUrl: str(fd.get("facebookUrl")),
        city: str(fd.get("city")),
        address: str(fd.get("address")),
      },
    });
    revalidatePath("/leads");
    return { ok: true, message: `Added ${lead.businessName}. Open it and click Re-analyse to score it.` };
  } catch (e) {
    return fail(e);
  }
}

export async function updateLeadAction(id: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  try {
    await requireUser();
    await prisma.lead.update({
      where: { id },
      data: {
        ownerName: str(fd.get("ownerName")),
        phone: str(fd.get("phone")),
        whatsapp: str(fd.get("whatsapp")),
        email: str(fd.get("email")),
        website: str(fd.get("website")),
        facebookUrl: str(fd.get("facebookUrl")),
        fbFollowers: num(fd.get("fbFollowers")),
        fbLikes: num(fd.get("fbLikes")),
        fbPostsPerMonth: num(fd.get("fbPostsPerMonth")),
        fbLastActiveAt: date(fd.get("fbLastActiveAt")),
        fbMessenger: fd.get("fbMessenger") === "on",
        notes: str(fd.get("notes")),
        followUpAt: date(fd.get("followUpAt")),
        dealValue: num(fd.get("dealValue")),
      },
    });
    revalidatePath(`/leads/${id}`);
    return { ok: true, message: "Saved." };
  } catch (e) {
    return fail(e);
  }
}

export async function setStatusAction(id: string, status: LeadStatus): Promise<ActionResult> {
  try {
    const user = await requireUser();
    if (!LEAD_STATUSES.includes(status)) return { ok: false, message: "Unknown status" };
    const now = new Date();
    await prisma.lead.update({
      where: { id },
      data: {
        status,
        ...(status === "REPLIED" ? { repliedAt: now } : {}),
        ...(status === "MEETING" ? { meetingAt: now } : {}),
        ...(status === "WON" ? { wonAt: now } : {}),
      },
    });
    await prisma.outreachLog.create({ data: { leadId: id, action: status.toLowerCase(), detail: `Status set to ${status}`, actor: user.email } });
    revalidatePath("/", "layout");
    return { ok: true, message: `Status: ${status}` };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteLeadAction(id: string): Promise<ActionResult> {
  try {
    await requireUser();
    await prisma.lead.delete({ where: { id } });
    revalidatePath("/leads");
    return { ok: true, message: "Lead deleted." };
  } catch (e) {
    return fail(e);
  }
}

// ---------------- Outreach (approval queue — never auto-sends) ----------------

export async function generateDraftAction(leadId: string, channel: Channel): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId } });
    await generateDraft(lead, channel, user.email ?? undefined);
    revalidatePath(`/leads/${leadId}`);
    revalidatePath("/queue");
    return { ok: true, message: "Draft added to the outreach queue for your review." };
  } catch (e) {
    return fail(e);
  }
}

/** Draft WhatsApp messages for qualified leads that have a phone number and no message yet. */
export async function bulkDraftAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const limit = Math.min(claudeConfigured() ? 10 : 50, Number(fd.get("limit") ?? 10));
    const leads = await prisma.lead.findMany({
      where: { status: "QUALIFIED", messages: { none: {} }, OR: [{ phone: { not: null } }, { whatsapp: { not: null } }] },
      orderBy: { leadScore: "desc" },
      take: limit,
    });
    let ok = 0;
    for (let i = 0; i < leads.length; i += 5) {
      const r = await Promise.allSettled(leads.slice(i, i + 5).map((l) => generateDraft(l, "WHATSAPP", user.email ?? undefined)));
      ok += r.filter((x) => x.status === "fulfilled").length;
    }
    revalidatePath("/", "layout");
    return { ok: true, message: leads.length ? `Prepared ${ok} WhatsApp messages. Open the WhatsApp Queue to send them.` : "No qualified leads with a phone number are waiting for a message." };
  } catch (e) {
    return fail(e);
  }
}

export type WhatsAppDraft = { ok: true; id: string; body: string; number: string | null; status: string } | { ok: false; message: string };

/** Get this lead's open WhatsApp message, or write a new one. Never sends anything. */
export async function prepareWhatsAppAction(leadId: string): Promise<WhatsAppDraft> {
  try {
    const user = await requireUser();
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId } });
    const number = toWhatsAppNumber(lead.whatsapp || lead.phone, lead.country);
    const existing = await prisma.outreachMessage.findFirst({
      where: { leadId, channel: "WHATSAPP", status: { in: ["DRAFT", "APPROVED"] } },
      orderBy: { createdAt: "desc" },
    });
    const m = existing ?? (await generateDraft(lead, "WHATSAPP", user.email ?? undefined));
    revalidatePath("/", "layout");
    return { ok: true, id: m.id, body: m.body, number, status: m.status };
  } catch (e) {
    const r = fail(e);
    return { ok: false, message: r.message };
  }
}

/** Save your edits and approve. The browser then opens WhatsApp for YOU to press send. */
export async function approveWhatsAppAction(id: string, body: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const m = await prisma.outreachMessage.findUniqueOrThrow({ where: { id } });
    if (m.status === "SENT") return { ok: true, message: "Already sent." };
    if (m.status === "DRAFT" || m.body !== body) {
      await prisma.outreachMessage.update({
        where: { id },
        data: { body, status: "APPROVED", approvedBy: user.email, approvedAt: m.approvedAt ?? new Date() },
      });
      if (m.status === "DRAFT") {
        await prisma.outreachLog.create({ data: { leadId: m.leadId, messageId: id, action: "approved", channel: m.channel, actor: user.email } });
      }
    }
    revalidatePath("/", "layout");
    return { ok: true, message: "Approved. WhatsApp is opening." };
  } catch (e) {
    return fail(e);
  }
}

export async function updateDraftAction(id: string, body: string, subject?: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const m = await prisma.outreachMessage.update({ where: { id }, data: { body, subject: subject ?? undefined } });
    await prisma.outreachLog.create({ data: { leadId: m.leadId, messageId: id, action: "edited", channel: m.channel, actor: user.email } });
    revalidatePath("/queue");
    return { ok: true, message: "Draft saved." };
  } catch (e) {
    return fail(e);
  }
}

export async function reviewDraftAction(id: string, decision: "APPROVED" | "REJECTED"): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const m = await prisma.outreachMessage.update({
      where: { id },
      data: { status: decision, ...(decision === "APPROVED" ? { approvedBy: user.email, approvedAt: new Date() } : {}) },
    });
    await prisma.outreachLog.create({ data: { leadId: m.leadId, messageId: id, action: decision.toLowerCase(), channel: m.channel, actor: user.email } });
    revalidatePath("/", "layout");
    return { ok: true, message: decision === "APPROVED" ? "Approved. Send it from the Approved tab." : "Rejected." };
  } catch (e) {
    return fail(e);
  }
}

/** Recorded after YOU send an approved message from WhatsApp/email/Messenger. */
export async function markSentAction(id: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const m = await prisma.outreachMessage.findUniqueOrThrow({ where: { id } });
    if (m.status !== "APPROVED") return { ok: false, message: "Only approved messages can be marked as sent." };
    const now = new Date();
    await prisma.$transaction([
      prisma.outreachMessage.update({ where: { id }, data: { status: "SENT", sentAt: now } }),
      prisma.lead.update({
        where: { id: m.leadId },
        data: { lastContactAt: now, followUpAt: new Date(now.getTime() + 3 * 86_400_000), status: "CONTACTED" },
      }),
      prisma.outreachLog.create({ data: { leadId: m.leadId, messageId: id, action: "sent", channel: m.channel, actor: user.email } }),
    ]);
    revalidatePath("/", "layout");
    return { ok: true, message: "Logged as sent. Follow-up set for 3 days from now." };
  } catch (e) {
    return fail(e);
  }
}

// ---------------- Knowledge base ----------------

export async function addKnowledgeAction(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  try {
    await requireUser();
    const title = str(fd.get("title"));
    const type = str(fd.get("type")) as DocType | null;
    if (!title || !type) return { ok: false, message: "Title and type are required" };
    const file = fd.get("file");
    await addKnowledgeDoc({ title, type, file: file instanceof File ? file : null, text: str(fd.get("text")) ?? undefined });
    revalidatePath("/knowledge");
    return { ok: true, message: "Added to knowledge base." };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteKnowledgeAction(id: string): Promise<ActionResult> {
  try {
    await requireUser();
    await prisma.knowledgeDoc.delete({ where: { id } });
    revalidatePath("/knowledge");
    return { ok: true, message: "Deleted." };
  } catch (e) {
    return fail(e);
  }
}
