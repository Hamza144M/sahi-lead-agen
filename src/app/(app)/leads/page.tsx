import Link from "next/link";
import { Download, ExternalLink, Globe, ThumbsUp as Facebook } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { buildLeadOrder, buildLeadWhere, LEAD_STATUSES, type LeadFilters } from "@/lib/filters";
import { formatDate } from "@/lib/utils";
import { EmptyState, PageHeader, ScoreBadge, StatusPill } from "@/components/ui";
import { WhatsAppButton } from "@/components/WhatsAppButton";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 50;

export default async function LeadsPage({ searchParams }: { searchParams: Promise<LeadFilters & { page?: string }> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1));
  const where = buildLeadWhere(sp);
  const [leads, count, cities] = await Promise.all([
    prisma.lead.findMany({ where, orderBy: buildLeadOrder(sp.sort), skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.lead.count({ where }),
    prisma.lead.findMany({ where: { city: { not: null } }, distinct: ["city"], select: { city: true }, orderBy: { city: "asc" }, take: 300 }),
  ]);
  const qs = (extra: Record<string, string>) =>
    new URLSearchParams({ ...(Object.fromEntries(Object.entries(sp).filter(([, v]) => v)) as Record<string, string>), ...extra }).toString();
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <>
      <PageHeader title="CRM" subtitle={`${count} leads match`}>
        {(["csv", "xlsx", "pdf"] as const).map((f) => (
          <a key={f} href={`/api/export?${qs({ format: f })}`} className="btn-secondary">
            <Download size={14} /> {f === "xlsx" ? "Excel" : f.toUpperCase()}
          </a>
        ))}
      </PageHeader>

      <form className="card mb-4 grid grid-cols-2 gap-3 p-4 md:grid-cols-4 xl:grid-cols-8">
        <input name="q" defaultValue={sp.q} placeholder="Search name, phone…" className="input col-span-2" />
        <input name="city" list="lead-cities" defaultValue={sp.city ?? ""} placeholder="Any city / country" className="input" autoComplete="off" />
        <datalist id="lead-cities">
          {cities.map((c) => (
            <option key={c.city} value={c.city ?? ""} />
          ))}
        </datalist>
        <select name="minRating" defaultValue={sp.minRating ?? ""} className="input">
          <option value="">Any rating</option>
          <option value="4.5">4.5+ ★</option>
          <option value="4">4.0+ ★</option>
          <option value="3.5">3.5+ ★</option>
        </select>
        <select name="minScore" defaultValue={sp.minScore ?? ""} className="input">
          <option value="">Any lead score</option>
          <option value="80">80+</option>
          <option value="60">60+</option>
          <option value="40">40+</option>
        </select>
        <select name="fbActivity" defaultValue={sp.fbActivity ?? ""} className="input">
          <option value="">Any Facebook</option>
          <option value="active">Active page</option>
          <option value="inactive">Inactive page</option>
          <option value="none">No page found</option>
        </select>
        <select name="website" defaultValue={sp.website ?? ""} className="input">
          <option value="">Any website</option>
          <option value="yes">Has website</option>
          <option value="no">No website</option>
        </select>
        <select name="status" defaultValue={sp.status ?? ""} className="input">
          <option value="">Any status</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.toLowerCase()}
            </option>
          ))}
        </select>
        <select name="sort" defaultValue={sp.sort ?? ""} className="input">
          <option value="">Sort: lead score</option>
          <option value="rating">Sort: rating</option>
          <option value="reviews">Sort: reviews</option>
          <option value="followup">Sort: follow-up date</option>
          <option value="newest">Sort: newest</option>
        </select>
        <div className="col-span-2 flex gap-2 md:col-span-1 xl:col-span-2">
          <button className="btn-primary flex-1">Filter</button>
          <Link href="/leads" className="btn-secondary">
            Reset
          </Link>
        </div>
      </form>

      {leads.length === 0 ? (
        <EmptyState title="No leads found">
          Try other filters, or <Link href="/discover" className="text-brand-600 underline">find new leads</Link>.
        </EmptyState>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[980px]">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800">
                <th className="th">Score</th>
                <th className="th">Business</th>
                <th className="th">City</th>
                <th className="th">Rating</th>
                <th className="th">Phone</th>
                <th className="th">Online</th>
                <th className="th">FB</th>
                <th className="th">Web</th>
                <th className="th">Status</th>
                <th className="th">Follow up</th>
                <th className="th"></th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id} className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50 dark:border-zinc-800/60 dark:hover:bg-zinc-800/30">
                  <td className="td">
                    <ScoreBadge value={l.leadScore} label="Lead score" />
                  </td>
                  <td className="td max-w-xs">
                    <Link href={`/leads/${l.id}`} className="font-medium hover:underline">
                      {l.businessName}
                    </Link>
                    <p className="truncate text-xs text-zinc-500">{l.category}</p>
                  </td>
                  <td className="td text-zinc-500">{l.city}</td>
                  <td className="td tabular-nums">
                    {l.googleRating ?? "–"} <span className="text-xs text-zinc-500">({l.reviewCount ?? 0})</span>
                  </td>
                  <td className="td whitespace-nowrap text-zinc-500">{l.phone ?? "–"}</td>
                  <td className="td">
                    <div className="flex gap-1.5 text-zinc-400">
                      {l.website && (
                        <a href={l.website} target="_blank" rel="noreferrer" title="Website" className="hover:text-brand-600">
                          <Globe size={15} />
                        </a>
                      )}
                      {l.facebookUrl && (
                        <a href={l.facebookUrl} target="_blank" rel="noreferrer" title="Facebook" className="hover:text-brand-600">
                          <Facebook size={15} />
                        </a>
                      )}
                      {l.googleMapsUrl && (
                        <a href={l.googleMapsUrl} target="_blank" rel="noreferrer" title="Google Maps" className="hover:text-brand-600">
                          <ExternalLink size={15} />
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="td">
                    <ScoreBadge value={l.facebookScore} label="Facebook activity" />
                  </td>
                  <td className="td">
                    <ScoreBadge value={l.websiteScore} label="Website score" />
                  </td>
                  <td className="td">
                    <StatusPill status={l.status} />
                  </td>
                  <td className="td whitespace-nowrap text-xs text-zinc-500">{formatDate(l.followUpAt)}</td>
                  <td className="td">
                    <WhatsAppButton leadId={l.id} businessName={l.businessName} hasPhone={Boolean(l.phone || l.whatsapp)} size="sm" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Link className="btn-secondary" href={`/leads?${qs({ page: String(page - 1) })}`}>
              Previous
            </Link>
          )}
          <span className="text-zinc-500">
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Link className="btn-secondary" href={`/leads?${qs({ page: String(page + 1) })}`}>
              Next
            </Link>
          )}
        </div>
      )}
    </>
  );
}
