import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { CLAUDE_MODEL } from "./config";

let client: Anthropic | null = null;

export function claudeConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

function getClient() {
  if (!client) client = new Anthropic(); // reads ANTHROPIC_API_KEY
  return client;
}

/**
 * Ask Claude for a JSON object matching `schema`.
 * Uses structured outputs (guaranteed-valid JSON) and server-side refusal fallbacks.
 */
export async function claudeJSON<T extends z.ZodType>(opts: {
  system: string;
  prompt: string;
  schema: T;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
}): Promise<z.infer<T>> {
  const res = await getClient().beta.messages.parse({
    model: CLAUDE_MODEL,
    max_tokens: opts.maxTokens ?? 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: opts.system,
    output_config: { effort: opts.effort ?? "medium", format: betaZodOutputFormat(opts.schema) },
    messages: [{ role: "user", content: opts.prompt }],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude declined this request");
  if (res.stop_reason === "max_tokens") throw new Error("Claude response was cut off (max_tokens)");
  if (!res.parsed_output) throw new Error("Claude returned no parseable output");
  return res.parsed_output as z.infer<T>;
}

/** Describe an image (screenshot of ad results, testimonial, etc.) for the knowledge base. */
export async function describeImage(base64: string, mediaType: "image/png" | "image/jpeg" | "image/webp" | "image/gif", hint: string) {
  const res = await getClient().beta.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
          {
            type: "text",
            text: `This image is from a marketing agency's portfolio (${hint}). Transcribe every number, metric, date, client name, and quote you can read (e.g. cost per result, leads, ROAS, spend, reach, messages started). Then write 2-3 sentences describing what result it proves. Plain text only.`,
          },
        ],
      },
    ],
  });
  if (res.stop_reason === "refusal") return "";
  return res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
}
