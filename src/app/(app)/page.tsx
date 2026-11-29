import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { QUALIFIED_THRESHOLD } from "@/lib/config";
import { formatDate, formatMYR } from "@/lib/utils";
import { PageHeader, ScoreBadge, StatusPill } from "@/components/ui";
import { WhatsAppButton } from "@/components/WhatsAppButton";

export const dynamic = "force-dynamic";

async function getStats() {
  // One transaction = one database connection, so the dashboard never exhausts the pool.
  const [total, qualified, prepared, approved, sent, replies, meetings, won, revenue, followUps, topLeads] = await prisma.$transaction([
    prisma.lead.count(),
    prisma.lead.count({ where: { leadScore: { gte: QUALIFIED_THRESHOLD }, status: { not: "DISQUALIFIED" } } }),
    prisma.outreachMessage.count(),
    prisma.outreachMessage.count({ where: { status: { in: ["APPROVED", "SENT"] } } }),
    prisma.outreachMessage.count({ where: { status: "SENT" } }),
    prisma.lead.count({ where: { repliedAt: { not: null } } }),
    prisma.lead.count({ where: { meetingAt: { not: null } } }),
    prisma.lead.count({ where: { status: "WON" } }),
    prisma.lead.aggregate({ _sum: { dealValue: true }, where: { status: "WON" } }),
    prisma.lead.findMany({ where: { followUpAt: { lte: new Date(Date.now() + 2 * 86_400_000) }, status: { notIn: ["WON", "LOST", "DISQUALIFIED"] } }, orderBy: { followUpAt: "asc" }, take: 6 }),
    prisma.lead.findMany({ where: { status: { in: ["NEW", "QUALIFIED"] } }, orderBy: { leadScore: { sort: "desc", nulls: "last" } }, take: 6 }),
  ]);
  // groupBy isn't typed well inside a batch transaction, so run these two afterwards, one at a time.
  const byCity = await prisma.lead.groupBy({ by: ["city"], _count: { _all: true }, orderBy: { _count: { city: "desc" } }, take: 8 });
  const byStatus = await prisma.lead.groupBy({ by: ["status"], _count: { _all: true } });
  return { total, qualified, prepared, approved, sent, replies, meetings, won, revenue: revenue._sum.dealValue ?? 0, byCity, byStatus, followUps, topLeads };
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-zinc-500">{sub}</p>}
    </div>
  );
}

const FUNNEL = ["NEW", "QUALIFIED", "CONTACTED", "REPLIED", "MEETING", "WON"] as const;

export default async function Dashboard() {
  const s = await getStats();
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const statusCount = Object.fromEntries(s.byStatus.map((r) => [r.status, r._count._all]));
  const maxFunnel = Math.max(1, ...FUNNEL.map((k) => statusCount[k] ?? 0));
  const maxCity = Math.max(1, ...s.byCity.map((c) => c._count._all));

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Your air conditioning lead pipeline at a glance" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total Leads" value={s.total} />
        <Stat label="Qualified Leads" value={s.qualified} sub={`${pct(s.qualified, s.total)} of total · score ≥ ${QUALIFIED_THRESHOLD}`} />
        <Stat label="WhatsApp Prepared" value={s.prepared} />
        <Stat label="WhatsApp Approved" value={s.approved} sub={`${s.sent} sent`} />
        <Stat label="Replies" value={s.replies} sub={`${pct(s.replies, s.sent)} reply rate`} />
        <Stat label="Meetings" value={s.meetings} />
        <Stat label="Clients Won" value={s.won} sub={`${pct(s.won, s.meetings)} of meetings`} />
        <Stat label="Revenue" value={formatMYR(s.revenue)} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <section className="card p-5">
          <h2 className="mb-4 text-sm font-semibold">Pipeline</h2>
          <div className="space-y-2.5">
            {FUNNEL.map((k) => (
              <div key={k} className="flex items-center gap-3 text-sm">
                <span className="w-24 shrink-0 text-xs capitalize text-zinc-500">{k.toLowerCase()}</span>
                <div className="h-5 flex-1 rounded bg-zinc-100 dark:bg-zinc-800">
                  <div className="h-5 rounded bg-brand-500" style={{ width: `${((statusCount[k] ?? 0) / maxFunnel) * 100}%` }} />
                </div>
                <span className="w-10 text-right tabular-nums">{statusCount[k] ?? 0}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="mb-4 text-sm font-semibold">Leads by city</h2>
          {s.byCity.length === 0 ? (
            <p className="text-sm text-zinc-500">No leads yet.</p>
          ) : (
            <div className="space-y-2.5">
              {s.byCity.map((c) => (
                <div key={c.city ?? "unknown"} className="flex items-center gap-3 text-sm">
                  <span className="w-28 shrink-0 truncate text-xs text-zinc-500">{c.city ?? "Unknown"}</span>
                  <div className="h-5 flex-1 rounded bg-zinc-100 dark:bg-zinc-800">
                    <div className="h-5 rounded bg-sky-500" style={{ width: `${(c._count._all / maxCity) * 100}%` }} />
                  </div>
                  <span className="w-10 text-right tabular-nums">{c._count._all}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card p-5">
          <h2 className="mb-3 text-sm font-semibold">Top leads to contact</h2>
          <LeadList leads={s.topLeads} empty="Find leads to get started." />
        </section>

        <section className="card p-5">
          <h2 className="mb-3 text-sm font-semibold">Follow-ups due</h2>
          <LeadList leads={s.followUps} empty="Nothing due in the next 2 days." showFollowUp />
        </section>
      </div>
    </>
  );
}

function LeadList({ leads, empty, showFollowUp }: { leads: Awaited<ReturnType<typeof getStats>>["topLeads"]; empty: string; showFollowUp?: boolean }) {
  if (!leads.length) return <p className="text-sm text-zinc-500">{empty}</p>;
  return (
    <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
      {leads.map((l) => (
        <li key={l.id} className="flex items-center gap-3 py-2">
          <ScoreBadge value={l.leadScore} />
          <Link href={`/leads/${l.id}`} className="min-w-0 flex-1 truncate text-sm hover:underline">
            {l.businessName}
            <span className="ml-2 text-xs text-zinc-500">{l.city}</span>
          </Link>
          {showFollowUp ? <span className="text-xs text-zinc-500">{formatDate(l.followUpAt)}</span> : <StatusPill status={l.status} />}
          <WhatsAppButton leadId={l.id} businessName={l.businessName} hasPhone={Boolean(l.phone || l.whatsapp)} size="sm" />
        </li>
      ))}
    </ul>
  );
}
