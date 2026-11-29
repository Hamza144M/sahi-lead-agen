import { prisma } from "@/lib/prisma";
import { LOCATION_SUGGESTIONS, TARGET_KEYWORDS } from "@/lib/config";
import { claudeConfigured } from "@/lib/claude";
import { facebookConfigured } from "@/lib/sources/facebook";
import { availableSources, defaultSourceId } from "@/lib/sources";
import { bulkDraftAction, createLeadAction, discoverAction, enrichBatchAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Notice, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function DiscoverPage() {
  const [runs, unscored, qualifiedNoDraft] = await Promise.all([
    prisma.discoveryRun.findMany({ orderBy: { startedAt: "desc" }, take: 15 }),
    prisma.lead.count({ where: { scoredAt: null } }),
    prisma.lead.count({ where: { status: "QUALIFIED", messages: { none: {} }, OR: [{ phone: { not: null } }, { whatsapp: { not: null } }] } }),
  ]);
  const sources = availableSources();
  const defaultSource = defaultSourceId();

  return (
    <>
      <PageHeader title="Find Leads" subtitle="Search, analyse and qualify air conditioning businesses anywhere in the world" />

      <div className="mb-4 space-y-2">
        {!claudeConfigured() && (
          <Notice>Running in free mode: scores are rule-based and messages are written from templates using your knowledge base. Add an ANTHROPIC_API_KEY any time for AI-written analysis and messages.</Notice>
        )}
        {!facebookConfigured() && (
          <Notice>
            Facebook pages are found from each business&apos;s website. Followers and posts need a Meta-approved Graph API token (FACEBOOK_ACCESS_TOKEN), or you can type them in on the lead page.
          </Notice>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-5">
          <h2 className="text-sm font-semibold">1. Search business listings</h2>
          <p className="mb-4 mt-1 text-xs text-zinc-500">Existing leads are updated, not duplicated. OpenStreetMap is free; Google Places has ratings and more businesses but needs a billing account.</p>
          <ActionForm action={discoverAction} className="space-y-3">
            <div>
              <label className="label">Source</label>
              <select name="source" className="input" defaultValue={defaultSource}>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Business type</label>
              <select name="keyword" className="input">
                {TARGET_KEYWORDS.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Location</label>
              <input name="city" list="locations" required defaultValue="Kuala Lumpur" placeholder="Any city or country, e.g. Dubai" className="input" autoComplete="off" />
              <datalist id="locations">
                {LOCATION_SUGGESTIONS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              <p className="mt-1 text-xs text-zinc-500">Type any city or country in the world. A city gives the best results.</p>
            </div>
            <div>
              <label className="label">Max results</label>
              <select name="max" className="input" defaultValue="60">
                <option>20</option>
                <option>40</option>
                <option>60</option>
              </select>
            </div>
            <SubmitButton pendingText="Searching…">Search</SubmitButton>
          </ActionForm>
        </section>

        <section className="card p-5">
          <h2 className="text-sm font-semibold">2. Analyse &amp; score</h2>
          <p className="mb-4 mt-1 text-xs text-zinc-500">
            Reads each website, finds the Facebook page and email, then scores the lead. <b>{unscored}</b> leads waiting.
          </p>
          <ActionForm action={enrichBatchAction} className="space-y-3">
            <div>
              <label className="label">Batch size</label>
              <select name="limit" className="input" defaultValue="10">
                <option>5</option>
                <option>10</option>
                <option>25</option>
              </select>
            </div>
            <SubmitButton pendingText="Analysing…">Analyse next batch</SubmitButton>
          </ActionForm>
          <p className="mt-3 text-xs text-zinc-500">A nightly job also searches and analyses new leads automatically.</p>
        </section>

        <section className="card p-5">
          <h2 className="text-sm font-semibold">3. Prepare WhatsApp messages</h2>
          <p className="mb-4 mt-1 text-xs text-zinc-500">
            Writes a personal WhatsApp message for each qualified lead with a phone number (<b>{qualifiedNoDraft}</b> waiting). They wait in the WhatsApp Queue for you to approve; nothing is sent automatically.
          </p>
          <ActionForm action={bulkDraftAction} className="space-y-3">
            <div>
              <label className="label">How many</label>
              <select name="limit" className="input" defaultValue="10">
                <option>5</option>
                <option>10</option>
                <option>25</option>
                <option>50</option>
              </select>
            </div>
            <SubmitButton pendingText="Writing…">Prepare WhatsApp messages</SubmitButton>
          </ActionForm>
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <section className="card p-5">
          <h2 className="mb-4 text-sm font-semibold">Add a lead manually</h2>
          <ActionForm action={createLeadAction} className="space-y-3">
            <input name="businessName" placeholder="Business name *" className="input" required />
            <input name="phone" placeholder="Phone (outside Malaysia: start with +, e.g. +971…)" className="input" />
            <input name="website" placeholder="Website" className="input" />
            <input name="facebookUrl" placeholder="Facebook page URL" className="input" />
            <input name="city" placeholder="City" className="input" />
            <SubmitButton>Add lead</SubmitButton>
          </ActionForm>
        </section>

        <section className="card overflow-x-auto p-5 lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold">Recent searches</h2>
          {runs.length === 0 ? (
            <p className="text-sm text-zinc-500">No searches yet.</p>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800">
                  <th className="th">When</th>
                  <th className="th">Search</th>
                  <th className="th">Found</th>
                  <th className="th">New</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60">
                    <td className="td text-zinc-500">{formatDate(r.startedAt)}</td>
                    <td className="td">
                      {r.keyword} · {r.city}
                    </td>
                    <td className="td tabular-nums">{r.found}</td>
                    <td className="td tabular-nums">{r.created}</td>
                    <td className="td">
                      <span className={r.status === "failed" ? "text-red-500" : "text-zinc-500"} title={r.error ?? ""}>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}
