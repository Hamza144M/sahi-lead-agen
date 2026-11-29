"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Copy, Loader2, MessageCircle } from "lucide-react";
import type { MessageStatus } from "@prisma/client";
import { approveWhatsAppAction, markSentAction, reviewDraftAction } from "@/app/actions";
import { ScoreBadge, StatusPill } from "@/components/ui";
import { toWhatsAppNumber } from "@/lib/utils";

export interface QueueItem {
  id: string;
  status: MessageStatus;
  body: string;
  sentAt: string | null;
  citedTitles: string[];
  lead: { id: string; businessName: string; city: string | null; phone: string | null; whatsapp: string | null; leadScore: number | null };
}

export function QueueCard({ item }: { item: QueueItem }) {
  const router = useRouter();
  const [body, setBody] = useState(item.body);
  const [opened, setOpened] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const number = toWhatsAppNumber(item.lead.whatsapp || item.lead.phone);
  const link = number ? `https://wa.me/${number}?text=${encodeURIComponent(body)}` : null;
  const open = item.status === "DRAFT" || item.status === "APPROVED";

  return (
    <article className="card flex flex-col p-4">
      <header className="mb-3 flex flex-wrap items-center gap-2">
        <ScoreBadge value={item.lead.leadScore} />
        <Link href={`/leads/${item.lead.id}`} className="font-medium hover:underline">
          {item.lead.businessName}
        </Link>
        <span className="text-xs text-zinc-500">{item.lead.city}</span>
        <span className="ml-auto flex items-center gap-1.5 text-xs text-zinc-500">
          {number ? `+${number}` : "no number"} <StatusPill status={item.status} />
        </span>
      </header>

      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        disabled={!open}
        rows={Math.min(14, Math.max(7, body.split("\n").length + 2))}
        className="input text-[15px] leading-relaxed"
      />
      {item.citedTitles.length > 0 && <p className="mt-1 text-xs text-zinc-500">Case study: {item.citedTitles.join(", ")}</p>}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      {open && !opened && (
        <footer className="mt-3 flex flex-wrap gap-2">
          {link ? (
            <a
              href={link}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                start(async () => {
                  const r = await approveWhatsAppAction(item.id, body);
                  if (!r.ok) setError(r.message);
                });
                setOpened(true);
              }}
              className="btn flex-1 bg-[#25D366] py-3 text-base text-white hover:bg-[#1ebe5a]"
            >
              <MessageCircle size={18} /> Approve &amp; open WhatsApp
            </a>
          ) : (
            <span className="flex-1 self-center text-sm text-amber-600">No valid phone number. Add one on the lead page.</span>
          )}
          <button
            type="button"
            className="btn-secondary py-3"
            onClick={async () => {
              await navigator.clipboard.writeText(body);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            <Copy size={14} /> {copied ? "Copied" : "Copy"}
          </button>
          <button
            type="button"
            disabled={pending}
            className="btn-danger py-3"
            onClick={() => start(async () => (await reviewDraftAction(item.id, "REJECTED"), router.refresh()))}
          >
            Skip
          </button>
        </footer>
      )}

      {open && opened && (
        <footer className="mt-3 rounded-lg bg-emerald-50 p-3 dark:bg-emerald-500/10">
          <p className="mb-2 text-sm font-medium">Did you press send in WhatsApp?</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pending}
              className="btn-primary flex-1 py-2.5"
              onClick={() =>
                start(async () => {
                  await approveWhatsAppAction(item.id, body);
                  const r = await markSentAction(item.id);
                  if (!r.ok) setError(r.message);
                  router.refresh();
                })
              }
            >
              {pending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Yes, I sent it
            </button>
            <button type="button" className="btn-secondary" onClick={() => setOpened(false)}>
              Not yet
            </button>
          </div>
        </footer>
      )}

      {item.status === "SENT" && item.sentAt && <p className="mt-2 text-xs text-zinc-500">Sent {new Date(item.sentAt).toLocaleString("en-MY")}</p>}
    </article>
  );
}
