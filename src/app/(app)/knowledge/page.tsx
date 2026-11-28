import type { DocType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { addKnowledgeAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/forms";
import { EmptyState, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/utils";
import { DeleteDoc } from "./DeleteDoc";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const TYPES: { value: DocType; label: string }[] = [
  { value: "CASE_STUDY", label: "Case study" },
  { value: "CLIENT_RESULT", label: "Client result" },
  { value: "FB_ADS_RESULT", label: "Facebook Ads result" },
  { value: "TESTIMONIAL", label: "Testimonial" },
  { value: "CAMPAIGN_REPORT", label: "Campaign report" },
  { value: "SCREENSHOT", label: "Screenshot" },
  { value: "OTHER", label: "Other" },
];

export default async function KnowledgePage() {
  const docs = await prisma.knowledgeDoc.findMany({ orderBy: { createdAt: "desc" } });
  return (
    <>
      <PageHeader title="Knowledge Base" subtitle="Proof the AI cites in outreach: results, case studies, testimonials, screenshots" />
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card h-fit p-5">
          <h2 className="mb-4 text-sm font-semibold">Add document</h2>
          <ActionForm action={addKnowledgeAction} className="space-y-3">
            <div>
              <label className="label">Title *</label>
              <input name="title" required className="input" placeholder="e.g. CoolAir KL: 312 WhatsApp leads at RM4.20" />
            </div>
            <div>
              <label className="label">Type *</label>
              <select name="type" className="input">
                {TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">File (PDF, DOCX, TXT, CSV, PNG, JPG · max 15 MB)</label>
              <input name="file" type="file" accept=".pdf,.docx,.txt,.md,.csv,.json,image/*" className="input file:mr-3 file:rounded file:border-0 file:bg-zinc-100 file:px-2 file:py-1 file:text-xs dark:file:bg-zinc-800" />
            </div>
            <div>
              <label className="label">…or paste text</label>
              <textarea name="text" rows={5} className="input" placeholder="Client, industry, what you did, results (spend, leads, cost per lead, ROAS), quote…" />
            </div>
            <SubmitButton pendingText="Reading & indexing…">Add to knowledge base</SubmitButton>
          </ActionForm>
          <p className="mt-3 text-xs text-zinc-500">Screenshots are read by AI, which transcribes the numbers so they can be quoted accurately.</p>
        </section>

        <section className="space-y-3 lg:col-span-2">
          {docs.length === 0 ? (
            <EmptyState title="No documents yet">Add your best results first: messages are only as convincing as the proof behind them.</EmptyState>
          ) : (
            docs.map((d) => (
              <article key={d.id} className="card p-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{d.title}</p>
                    <p className="text-xs text-zinc-500">
                      {TYPES.find((t) => t.value === d.type)?.label} · {d.fileName ?? "pasted text"} · {formatDate(d.createdAt)}
                    </p>
                  </div>
                  <DeleteDoc id={d.id} />
                </div>
                {d.summary && <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">{d.summary}</p>}
                {d.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {d.tags.map((t) => (
                      <span key={t} className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                        {t}
                      </span>
                    ))}
                  </div>
                )}
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs text-zinc-500">Extracted text</summary>
                  <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-zinc-50 p-2 text-xs dark:bg-zinc-950">{d.content.slice(0, 5000)}</pre>
                </details>
              </article>
            ))
          )}
        </section>
      </div>
    </>
  );
}
