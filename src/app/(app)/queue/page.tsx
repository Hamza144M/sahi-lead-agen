import Link from "next/link";
import type { MessageStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { cn, formatDate, toWhatsAppNumber } from "@/lib/utils";
import { EmptyState, Notice, PageHeader } from "@/components/ui";
import { QueueCard, type QueueItem } from "./QueueCard";

export const dynamic = "force-dynamic";

type Tab = "TODO" | "SENT" | "REJECTED" | "LOG";
const TABS: { key: Tab; label: string; statuses: MessageStatus[] }[] = [
  { key: "TODO", label: "To send", statuses: ["DRAFT", "APPROVED"] },
  { key: "SENT", label: "Sent", statuses: ["SENT"] },
  { key: "REJECTED", label: "Skipped", statuses: ["REJECTED"] },
  { key: "LOG", label: "History", statuses: [] },
];

export default async function QueuePage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: raw } = await searchParams;
  // Old links used ?status=DRAFT / APPROVED; both now live under "To send".
  const status: Tab = raw === "DRAFT" || raw === "APPROVED" ? "TODO" : (TABS.find((t) => t.key === raw)?.key ?? "TODO");
  const byStatus = Object.fromEntries((await prisma.outreachMessage.groupBy({ by: ["status"], _count: { _all: true } })).map((r) => [r.status, r._count._all]));
  const counts = Object.fromEntries(TABS.map((t) => [t.key, t.statuses.reduce((n, st) => n + (byStatus[st] ?? 0), 0)]));

  return (
    <>
      <PageHeader title="WhatsApp Queue" subtitle="Check each message, tap the green button, and press send in WhatsApp. Nothing is ever sent automatically." />
      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/queue?status=${t.key}`}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm",
              status === t.key ? "border-brand-600 font-medium text-brand-700 dark:text-brand-100" : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200",
            )}
          >
            {t.label}
            {t.key !== "LOG" && <span className="ml-1.5 text-xs text-zinc-400">{counts[t.key] ?? 0}</span>}
          </Link>
        ))}
      </div>
      {status === "LOG" ? <OutreachLog /> : <Messages statuses={TABS.find((t) => t.key === status)!.statuses} />}
    </>
  );
}

async function Messages({ statuses }: { statuses: MessageStatus[] }) {
  const todo = statuses.includes("DRAFT");
  const messages = await prisma.outreachMessage.findMany({
    where: { status: { in: statuses } },
    include: { lead: true },
    orderBy: todo ? [{ lead: { leadScore: { sort: "desc", nulls: "last" } } }] : [{ updatedAt: "desc" }],
    take: 100,
  });
  if (!messages.length) {
    return (
      <EmptyState title={todo ? "No messages waiting" : "Nothing here yet"}>
        {todo && (
          <>
            Click <b>Prepare WhatsApp messages</b> on <Link href="/discover" className="text-brand-600 underline">Find Leads</Link>, or the green WhatsApp button on any lead.
          </>
        )}
      </EmptyState>
    );
  }
  const docIds = [...new Set(messages.flatMap((m) => m.caseStudyIds))];
  const docs = new Map((await prisma.knowledgeDoc.findMany({ where: { id: { in: docIds } }, select: { id: true, title: true } })).map((d) => [d.id, d.title]));
  const items: QueueItem[] = messages.map((m) => ({
    id: m.id,
    status: m.status,
    body: m.body,
    sentAt: m.sentAt?.toISOString() ?? null,
    citedTitles: m.caseStudyIds.map((id) => docs.get(id)).filter((t): t is string => Boolean(t)),
    lead: {
      id: m.lead.id,
      businessName: m.lead.businessName,
      city: m.lead.city,
      phone: m.lead.phone,
      whatsapp: m.lead.whatsapp,
      leadScore: m.lead.leadScore,
    },
    number: toWhatsAppNumber(m.lead.whatsapp || m.lead.phone, m.lead.country),
  }));
  return (
    <div className="space-y-3">
      {todo && <Notice>For each message: tap <b>Approve &amp; open WhatsApp</b>, press send in WhatsApp, then come back and tap <b>Yes, I sent it</b>.</Notice>}
      <div className="grid gap-3 xl:grid-cols-2">
        {items.map((i) => (
          <QueueCard key={i.id} item={i} />
        ))}
      </div>
    </div>
  );
}

async function OutreachLog() {
  const logs = await prisma.outreachLog.findMany({ include: { lead: { select: { id: true, businessName: true } } }, orderBy: { createdAt: "desc" }, take: 200 });
  if (!logs.length) return <EmptyState title="No outreach activity yet" />;
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[640px]">
        <thead>
          <tr className="border-b border-zinc-200 dark:border-zinc-800">
            <th className="th">When</th>
            <th className="th">Lead</th>
            <th className="th">Action</th>
            <th className="th">Channel</th>
            <th className="th">By</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((l) => (
            <tr key={l.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60">
              <td className="td whitespace-nowrap text-zinc-500">
                {formatDate(l.createdAt)} {l.createdAt.toLocaleTimeString("en-MY", { hour: "2-digit", minute: "2-digit" })}
              </td>
              <td className="td">
                <Link href={`/leads/${l.lead.id}`} className="hover:underline">
                  {l.lead.businessName}
                </Link>
              </td>
              <td className="td capitalize">{l.action}</td>
              <td className="td text-zinc-500">{l.channel?.toLowerCase() ?? "–"}</td>
              <td className="td text-zinc-500">{l.actor ?? "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
