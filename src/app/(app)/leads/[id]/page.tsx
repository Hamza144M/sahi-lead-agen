import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { prisma } from "@/lib/prisma";
import type { WebsiteSignals } from "@/lib/sources/types";
import { formatDate, formatMYR } from "@/lib/utils";
import { PageHeader, ScoreBar, StatusPill } from "@/components/ui";
import { LeadActions, LeadEditForm, StatusButtons } from "./LeadControls";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <span className="text-zinc-500">{k}</span>
      <span className="text-right">{v ?? "–"}</span>
    </div>
  );
}

function Link2({ href, children }: { href?: string | null; children?: React.ReactNode }) {
  if (!href) return <>–</>;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-600 hover:underline dark:text-brand-100">
      {children ?? "Open"} <ExternalLink size={12} />
    </a>
  );
}

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lead = await prisma.lead.findUnique({
    where: { id },
    include: { messages: { orderBy: { createdAt: "desc" } }, logs: { orderBy: { createdAt: "desc" }, take: 30 } },
  });
  if (!lead) notFound();
  const ws = lead.websiteSignals as WebsiteSignals | null;
  const posts = (lead.fbLatestPosts as { message: string; createdAt: string; url?: string }[] | null) ?? [];
  const opps = (lead.aiOpportunities as string[] | null) ?? [];
  const yes = (b?: boolean) => (b ? "Yes" : "No");

  return (
    <>
      <Link href="/leads" className="mb-3 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
        <ArrowLeft size={14} /> CRM
      </Link>
      <PageHeader title={lead.businessName} subtitle={[lead.category, lead.city].filter(Boolean).join(" · ")}>
        <StatusPill status={lead.status} />
      </PageHeader>

      <div className="mb-4">
        <LeadActions lead={lead} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3 [&>*]:min-w-0">
        <div className="space-y-4 xl:col-span-2">
          <section className="card p-5">
            <h2 className="mb-4 text-sm font-semibold">AI analysis</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <ScoreBar label="Overall lead score" value={lead.leadScore} />
              <ScoreBar label="Business health" value={lead.healthScore} />
              <ScoreBar label="Growth opportunity" value={lead.growthScore} />
              <ScoreBar label="Facebook activity" value={lead.facebookScore} />
              <ScoreBar label="Marketing" value={lead.marketingScore} />
              <ScoreBar label="Website" value={lead.websiteScore} />
            </div>
            {lead.aiSummary && <p className="mt-5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{lead.aiSummary}</p>}
            {opps.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-600 dark:text-zinc-300">
                {opps.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-zinc-500">{lead.scoredAt ? `Scored ${formatDate(lead.scoredAt)}` : "Not analysed yet. Click Re-analyse."}</p>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 text-sm font-semibold">WhatsApp messages</h2>
            {lead.messages.length === 0 ? (
              <p className="text-sm text-zinc-500">No messages yet. Click the green WhatsApp button above.</p>
            ) : (
              <ul className="space-y-3">
                {lead.messages.map((m) => (
                  <li key={m.id} className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                    <div className="mb-2 flex items-center gap-2 text-xs text-zinc-500">
                      <StatusPill status={m.status} /> {m.channel.toLowerCase()} · {formatDate(m.createdAt)}
                      <Link href={`/queue?status=${m.status}`} className="ml-auto text-brand-600 hover:underline">
                        Open in queue
                      </Link>
                    </div>
                    {m.subject && <p className="mb-1 text-sm font-medium">{m.subject}</p>}
                    <p className="whitespace-pre-wrap text-sm text-zinc-600 dark:text-zinc-300">{m.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-5">
            <h2 className="mb-4 text-sm font-semibold">CRM details</h2>
            <div className="mb-5">
              <p className="label">Status</p>
              <StatusButtons id={lead.id} status={lead.status} />
            </div>
            <LeadEditForm lead={lead} />
          </section>
        </div>

        <div className="space-y-4">
          <section className="card divide-y divide-zinc-100 p-5 dark:divide-zinc-800">
            <h2 className="pb-2 text-sm font-semibold">Business</h2>
            <Row k="Owner" v={lead.ownerName} />
            <Row k="Phone" v={lead.phone} />
            <Row k="Email" v={lead.email} />
            <Row k="Website" v={<Link2 href={lead.website}>{lead.website?.replace(/^https?:\/\//, "").slice(0, 30)}</Link2>} />
            <Row k="Google Maps" v={<Link2 href={lead.googleMapsUrl} />} />
            <Row k="Rating" v={lead.googleRating ? `${lead.googleRating} ★ (${lead.reviewCount ?? 0} reviews)` : null} />
            <Row k="Address" v={<span className="text-xs">{lead.address}</span>} />
            <Row k="Last contact" v={formatDate(lead.lastContactAt)} />
            <Row k="Follow up" v={formatDate(lead.followUpAt)} />
            {lead.status === "WON" && <Row k="Revenue" v={formatMYR(lead.dealValue)} />}
          </section>

          <section className="card divide-y divide-zinc-100 p-5 dark:divide-zinc-800">
            <h2 className="pb-2 text-sm font-semibold">Facebook</h2>
            <Row k="Page" v={<Link2 href={lead.facebookUrl} />} />
            <Row k="Followers" v={lead.fbFollowers?.toLocaleString()} />
            <Row k="Likes" v={lead.fbLikes?.toLocaleString()} />
            <Row k="Messenger" v={lead.fbMessenger == null ? null : yes(lead.fbMessenger)} />
            <Row k="Last active" v={formatDate(lead.fbLastActiveAt)} />
            <Row k="Posts / month" v={lead.fbPostsPerMonth} />
            {posts.length > 0 && (
              <div className="pt-3">
                <p className="label">Latest posts</p>
                <ul className="space-y-2">
                  {posts.map((p, i) => (
                    <li key={i} className="text-xs text-zinc-600 dark:text-zinc-400">
                      <span className="text-zinc-400">{formatDate(p.createdAt)}</span> {p.message.slice(0, 160) || "(no text)"}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {ws && (
            <section className="card divide-y divide-zinc-100 p-5 dark:divide-zinc-800">
              <h2 className="pb-2 text-sm font-semibold">Website check</h2>
              <Row k="Reachable" v={yes(ws.reachable)} />
              <Row k="HTTPS" v={yes(ws.https)} />
              <Row k="Mobile friendly" v={yes(ws.mobileViewport)} />
              <Row k="Meta Pixel" v={yes(ws.hasMetaPixel)} />
              <Row k="Google Analytics / GTM" v={yes(ws.hasGoogleAnalytics || ws.hasGoogleTagManager)} />
              <Row k="WhatsApp button" v={yes(ws.hasWhatsAppLink)} />
              <Row k="Contact form" v={yes(ws.hasContactForm)} />
              <Row k="Load time" v={ws.loadMs ? `${(ws.loadMs / 1000).toFixed(1)}s` : null} />
            </section>
          )}

          <section className="card p-5">
            <h2 className="mb-3 text-sm font-semibold">Activity log</h2>
            {lead.logs.length === 0 ? (
              <p className="text-sm text-zinc-500">No activity yet.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {lead.logs.map((l) => (
                  <li key={l.id} className="flex gap-2">
                    <span className="w-20 shrink-0 text-zinc-400">{formatDate(l.createdAt)}</span>
                    <span>
                      <b className="font-medium capitalize">{l.action}</b>
                      {l.channel && ` · ${l.channel.toLowerCase()}`}
                      {l.actor && <span className="text-zinc-500"> by {l.actor}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
