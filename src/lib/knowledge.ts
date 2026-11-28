import { z } from "zod";
import type { DocType, KnowledgeDoc } from "@prisma/client";
import { prisma } from "./prisma";
import { claudeConfigured, claudeJSON, describeImage } from "./claude";

const MAX_CONTENT = 60_000;

/** Turn an uploaded file into searchable text. */
export async function extractText(file: File, type: DocType): Promise<string> {
  const buf = Buffer.from(await file.arrayBuffer());
  const name = file.name.toLowerCase();
  const mime = file.type;

  if (mime === "application/pdf" || name.endsWith(".pdf")) {
    const pdf = (await import("pdf-parse/lib/pdf-parse.js")).default;
    return (await pdf(buf)).text;
  }
  if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    return (await mammoth.extractRawText({ buffer: buf })).value;
  }
  if (mime.startsWith("image/")) {
    // Free mode can't read images: the numbers should be typed into the text box alongside the upload.
    if (!claudeConfigured()) return "";
    const mt = (["image/png", "image/jpeg", "image/webp", "image/gif"].includes(mime) ? mime : "image/png") as
      | "image/png"
      | "image/jpeg"
      | "image/webp"
      | "image/gif";
    return describeImage(buf.toString("base64"), mt, type.replace(/_/g, " ").toLowerCase());
  }
  // txt, md, csv, json, html
  return buf.toString("utf8");
}

const SummarySchema = z.object({
  summary: z.string().describe("2-4 sentences: client industry, what was done, and the hard numbers achieved"),
  tags: z.array(z.string()).describe("3-8 lowercase tags, e.g. industry, city, metric types"),
});

export async function summarise(title: string, content: string) {
  if (!claudeConfigured() || !content.trim()) {
    const summary = content.replace(/\s+/g, " ").trim().slice(0, 400);
    const tags = [...new Set((`${title} ${content}`.toLowerCase().match(/aircond|aircon|hvac|facebook|whatsapp|leads|roas|kuala lumpur|selangor|johor|penang|ipoh|melaka|shah alam|putrajaya/g) ?? []))];
    return { summary, tags };
  }
  return claudeJSON({
    system: "You index a marketing agency's portfolio documents so they can be cited in outreach. Never invent numbers.",
    prompt: `Title: ${title}\n\nDocument:\n${content.slice(0, 30_000)}`,
    schema: SummarySchema,
    effort: "low",
    maxTokens: 2000,
  });
}

export async function addKnowledgeDoc(input: { title: string; type: DocType; file?: File | null; text?: string }) {
  let content = input.text?.trim() ?? "";
  if (input.file && input.file.size > 0) content = [content, await extractText(input.file, input.type)].filter(Boolean).join("\n\n");
  content = content.slice(0, MAX_CONTENT);
  if (!content) {
    throw new Error(
      input.file?.type.startsWith("image/") && !claudeConfigured()
        ? "In free mode screenshots can't be read automatically. Type the key results (e.g. 312 leads at RM4.20 each) into the text box and upload again."
        : "Nothing to save: upload a file or paste text.",
    );
  }
  const { summary, tags } = await summarise(input.title, content);
  return prisma.knowledgeDoc.create({
    data: {
      title: input.title,
      type: input.type,
      fileName: input.file?.name,
      mimeType: input.file?.type,
      content,
      summary,
      tags: tags.map((t) => t.toLowerCase()),
    },
  });
}

/** Type weight: proof that converts best in cold outreach first. */
const TYPE_WEIGHT: Record<DocType, number> = {
  CASE_STUDY: 5,
  FB_ADS_RESULT: 5,
  CLIENT_RESULT: 4,
  TESTIMONIAL: 3,
  CAMPAIGN_REPORT: 3,
  SCREENSHOT: 2,
  OTHER: 1,
};

/**
 * Lightweight retrieval: rank documents by keyword overlap with the lead
 * (industry, city, services) plus document-type weight. Good for a portfolio of
 * up to a few hundred docs; swap for pgvector embeddings if it grows larger.
 */
export async function retrieveForLead(lead: { city?: string | null; category?: string | null }, limit = 5): Promise<KnowledgeDoc[]> {
  const docs = await prisma.knowledgeDoc.findMany({ orderBy: { createdAt: "desc" }, take: 500 });
  const terms = [
    "aircond", "air conditioning", "air-cond", "hvac", "aircon", "cooling", "service", "home service", "malaysia",
    "whatsapp", "leads", "messages", "cost per", "roas",
    ...(lead.city ? [lead.city.toLowerCase()] : []),
    ...(lead.category ? lead.category.toLowerCase().split(/\s+/) : []),
  ];
  const scored = docs.map((d) => {
    const hay = `${d.title} ${d.summary ?? ""} ${d.tags.join(" ")} ${d.content.slice(0, 5000)}`.toLowerCase();
    const hits = terms.reduce((n, t) => n + (hay.includes(t) ? 1 : 0), 0);
    return { d, score: hits * 2 + TYPE_WEIGHT[d.type] };
  });
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.d);
}
