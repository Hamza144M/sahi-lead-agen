"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Copy, Mail, MessageCircle, Send } from "lucide-react";
import type { Channel, MessageStatus } from "@prisma/client";
import { markSentAction, reviewDraftAction, updateDraftAction } from "@/app/actions";
import { ActionButton } from "@/components/forms";
import { ScoreBadge, StatusPill } from "@/components/ui";
import { toWhatsAppNumber } from "@/lib/utils";

export interface QueueItem {
  id: string;
  channel: Channel;
  status: MessageStatus;
  subject: string | null;
  body: string;
  createdAt: string;
  approvedBy: string | null;
  sentAt: string | null;
  citedTitles: string[];
  lead: { id: string; businessName: string; city: string | null; phone: string | null; whatsapp: string | null; email: string | null; facebookUrl: string | null; leadScore: number | null };
}

function sendLink(item: QueueItem, body: string, subject: string) {
  const { lead } = item;
  if (item.channel === "WHATSAPP") {
    const n = toWhatsAppNumber(lead.whatsapp || lead.phone);
    return n ? `https://wa.me/${n}?text=${encodeURIComponent(body)}` : null;
  }
  if (item.channel === "EMAIL") {
    return lead.email ? `mailto:${lead.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` : null;
  }
  // Messenger: m.me opens a chat with the page; the text is copied to the clipboard to paste.
  if (lead.facebookUrl) {
    try {
      const u = new URL(lead.facebookUrl);
      const slug = u.pathname.startsWith("/profile.php") ? u.searchParams.get("id") : u.pathname.split("/").filter(Boolean)[0];
      return slug ? `https://m.me/${slug}` : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function QueueCard({ item }: { item: QueueItem }) {
  const router = useRouter();
  const [body, setBody] = useState(item.body);
  const [subject, setSubject] = useState(item.subject ?? "");
  const [copied, setCopied] = useState(false);
  const dirty = body !== item.body || subject !== (item.subject ?? "");
  const link = sendLink(item, body, subject);
  const editable = item.status === "DRAFT" || item.status === "APPROVED";
  const Icon = item.channel === "EMAIL" ? Mail : item.channel === "WHATSAPP" ? MessageCircle : Send;

  const copy = async () => {
    await navigator.clipboard.writeText(item.channel === "EMAIL" ? `${subject}\n\n${body}` : body);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <article className="card p-4">
      <header className="mb-3 flex flex-wrap items-center gap-2">
        <ScoreBadge value={item.lead.leadScore} />
        <Link href={`/leads/${item.lead.id}`} className="font-medium hover:underline">
          {item.lead.businessName}
        </Link>
        <span className="text-xs text-zinc-500">{item.lead.city}</span>
        <span className="ml-auto flex items-center gap-1.5 text-xs text-zinc-500">
          <Icon size={13} /> {item.channel.toLowerCase()} <StatusPill status={item.status} />
        </span>
      </header>

      {item.channel === "EMAIL" && (
        <input value={subject} onChange={(e) => setSubject(e.target.value)} disabled={!editable} className="input mb-2 font-medium" placeholder="Subject" />
      )}
      <textarea value={body} onChange={(e) => setBody(e.target.value)} disabled={!editable} rows={Math.min(14, Math.max(6, body.split("\n").length + 2))} className="input leading-relaxed" />
      <div className="mt-1 flex flex-wrap justify-between gap-2 text-xs text-zinc-500">
        <span>{item.citedTitles.length ? `Cites: ${item.citedTitles.join(", ")}` : "No case study cited"}</span>
        <span>{body.split(/\s+/).filter(Boolean).length} words</span>
      </div>

      <footer className="mt-3 flex flex-wrap gap-2">
        {dirty && (
          <ActionButton className="btn-secondary" action={() => updateDraftAction(item.id, body, subject || undefined)} onDone={() => router.refresh()}>
            Save edits
          </ActionButton>
        )}
        {item.status === "DRAFT" && (
          <>
            <ActionButton
              className="btn-primary"
              action={async () => {
                if (dirty) await updateDraftAction(item.id, body, subject || undefined);
                return reviewDraftAction(item.id, "APPROVED");
              }}
              onDone={() => router.refresh()}
            >
              Approve
            </ActionButton>
            <ActionButton className="btn-danger" action={() => reviewDraftAction(item.id, "REJECTED")} onDone={() => router.refresh()}>
              Reject
            </ActionButton>
          </>
        )}
        {item.status === "APPROVED" && (
          <>
            {link ? (
              <a href={link} target="_blank" rel="noreferrer" onClick={() => item.channel === "MESSENGER" && copy()} className="btn-primary">
                <Icon size={14} /> Open {item.channel === "EMAIL" ? "email" : item.channel === "WHATSAPP" ? "WhatsApp" : "Messenger"}
              </a>
            ) : (
              <span className="self-center text-xs text-amber-600">No {item.channel.toLowerCase()} contact on this lead</span>
            )}
            <button type="button" className="btn-secondary" onClick={copy}>
              <Copy size={14} /> {copied ? "Copied" : "Copy"}
            </button>
            <ActionButton className="btn-secondary" confirm="Did you send this message? It will be logged as sent." action={() => markSentAction(item.id)} onDone={() => router.refresh()}>
              I sent it
            </ActionButton>
          </>
        )}
        {item.status === "SENT" && item.sentAt && <span className="text-xs text-zinc-500">Sent {new Date(item.sentAt).toLocaleString("en-MY")}</span>}
      </footer>
    </article>
  );
}
