import Link from "next/link";
import type { MessageStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { cn, formatDate } from "@/lib/utils";
import { EmptyState, Notice, PageHeader } from "@/components/ui";
import { QueueCard, type QueueItem } from "./QueueCard";

export const dynamic = "force-dynamic";

const TABS: { key: MessageStatus | "LOG"; label: string }[] = [
  { key: "DRAFT", label: "To review" },
  { key: "APPROVED", label: "Approved" },
  { key: "SENT", label: "Sent" },
  { key: "REJECTED", label: "Rejected" },
  { key: "LOG", label: "Outreach log" },
];

export default async function QueuePage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: raw } = await searchParams;
  const status = (TABS.find((t) => t.key === raw)?.key ?? "DRAFT") as MessageStatus | "LOG";
  const counts = Object.fromEntries((await prisma.outreachMessage.groupBy({ by: ["status"], _count: { _all: true } })).map((r) => [r.status, r._count._all]));

  return (
    <>
      <PageHeader title="Outreach Queue" subtitle="Review, edit and approve every message. Nothing is ever sent automatically." />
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
      {status === "LOG" ? <OutreachLog /> : <Messages status={status} />}
    </>
  );
}

async function Messages({ status }: { status: MessageStatus }) {
  const messages = await prisma.outreachMessage.findMany({
    where: { status },
    include: { lead: true },
    orderBy: status === "DRAFT" ? [{ lead: { leadScore: { sort: "desc", nulls: "last" } } }] : [{ updatedAt: "desc" }],
    take: 100,
  });
  if (!messages.length) {
    return (
      <EmptyState title={status === "DRAFT" ? "No drafts waiting" : `No ${status.toLowerCase()} messages`}>
        {status === "DRAFT" && (
          <>
            Prepare drafts from <Link href="/discover" className="text-brand-600 underline">Find Leads</Link> or from any lead page.
          </>
        )}
      </EmptyState>
    );
  }
  const docIds = [...new Set(messages.flatMap((m) => m.caseStudyIds))];
  const docs = new Map((await prisma.knowledgeDoc.findMany({ where: { id: { in: docIds } }, select: { id: true, title: true } })).map((d) => [d.id, d.title]));
  const items: QueueItem[] = messages.map((m) => ({
    id: m.id,
    channel: m.channel,
    status: m.status,
    subject: m.subject,
    body: m.body,
    createdAt: m.createdAt.toISOString(),
    approvedBy: m.approvedBy,
    sentAt: m.sentAt?.toISOString() ?? null,
    citedTitles: m.caseStudyIds.map((id) => docs.get(id)).filter((t): t is string => Boolean(t)),
    lead: {
      id: m.lead.id,
      businessName: m.lead.businessName,
      city: m.lead.city,
      phone: m.lead.phone,
      whatsapp: m.lead.whatsapp,
      email: m.lead.email,
      facebookUrl: m.lead.facebookUrl,
      leadScore: m.lead.leadScore,
    },
  }));
  return (
    <div className="space-y-3">
      {status === "APPROVED" && (
        <Notice>Open each message in WhatsApp, email or Messenger, send it yourself, then click &quot;I sent it&quot; so it&apos;s logged and a follow-up is scheduled.</Notice>
      )}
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
