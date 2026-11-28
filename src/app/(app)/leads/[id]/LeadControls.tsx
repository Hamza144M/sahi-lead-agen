"use client";

import { useRouter } from "next/navigation";
import type { Channel, Lead, LeadStatus } from "@prisma/client";
import { enrichLeadAction, generateDraftAction, setStatusAction, updateLeadAction, deleteLeadAction } from "@/app/actions";
import { ActionButton, ActionForm, SubmitButton } from "@/components/forms";
import { LEAD_STATUSES } from "@/lib/filters";
import { cn } from "@/lib/utils";

const d = (v: Date | null) => (v ? new Date(v).toISOString().slice(0, 10) : "");

export function StatusButtons({ id, status }: { id: string; status: LeadStatus }) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap gap-1.5">
      {LEAD_STATUSES.map((s) => (
        <ActionButton
          key={s}
          action={() => setStatusAction(id, s)}
          onDone={() => router.refresh()}
          className={cn("btn px-2.5 py-1 text-xs", s === status ? "bg-brand-600 text-white" : "border border-zinc-300 dark:border-zinc-700")}
        >
          {s.toLowerCase()}
        </ActionButton>
      ))}
    </div>
  );
}

export function LeadActions({ lead }: { lead: Pick<Lead, "id" | "phone" | "email" | "facebookUrl"> }) {
  const router = useRouter();
  const channels: { c: Channel; label: string; ok: boolean }[] = [
    { c: "WHATSAPP", label: "WhatsApp draft", ok: Boolean(lead.phone) },
    { c: "EMAIL", label: "Email draft", ok: Boolean(lead.email) },
    { c: "MESSENGER", label: "Messenger draft", ok: Boolean(lead.facebookUrl) },
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {channels.map(({ c, label, ok }) => (
        <ActionButton key={c} className={ok ? "btn-primary" : "btn-secondary"} action={() => generateDraftAction(lead.id, c)} onDone={() => router.refresh()}>
          {label}
        </ActionButton>
      ))}
      <ActionButton action={() => enrichLeadAction(lead.id)} onDone={() => router.refresh()}>
        Re-analyse
      </ActionButton>
      <ActionButton
        className="btn-danger"
        confirm="Delete this lead and all its messages?"
        action={() => deleteLeadAction(lead.id)}
        onDone={(r) => r.ok && router.push("/leads")}
      >
        Delete
      </ActionButton>
    </div>
  );
}

function F({ name, label, type = "text", value }: { name: string; label: string; type?: string; value: string | number | null }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input name={name} type={type} defaultValue={value ?? ""} className="input" step={type === "number" ? "any" : undefined} />
    </div>
  );
}

export function LeadEditForm({ lead }: { lead: Lead }) {
  return (
    <ActionForm action={updateLeadAction.bind(null, lead.id)} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <F name="ownerName" label="Owner name" value={lead.ownerName} />
        <F name="phone" label="Phone" value={lead.phone} />
        <F name="whatsapp" label="WhatsApp (if different)" value={lead.whatsapp} />
        <F name="email" label="Email" type="email" value={lead.email} />
        <F name="website" label="Website" value={lead.website} />
        <F name="facebookUrl" label="Facebook page" value={lead.facebookUrl} />
      </div>
      <details className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
        <summary className="cursor-pointer text-xs font-medium text-zinc-500">Facebook stats (fill in by hand if the Graph API can&apos;t read this page)</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <F name="fbFollowers" label="Followers" type="number" value={lead.fbFollowers} />
          <F name="fbLikes" label="Likes" type="number" value={lead.fbLikes} />
          <F name="fbPostsPerMonth" label="Posts per month" type="number" value={lead.fbPostsPerMonth} />
          <F name="fbLastActiveAt" label="Last post date" type="date" value={d(lead.fbLastActiveAt)} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="fbMessenger" defaultChecked={lead.fbMessenger ?? false} /> Messenger available
          </label>
        </div>
      </details>
      <div className="grid gap-3 sm:grid-cols-2">
        <F name="followUpAt" label="Follow-up date" type="date" value={d(lead.followUpAt)} />
        <F name="dealValue" label="Deal value (MYR)" type="number" value={lead.dealValue} />
      </div>
      <div>
        <label className="label">Notes</label>
        <textarea name="notes" defaultValue={lead.notes ?? ""} rows={4} className="input" />
      </div>
      <SubmitButton pendingText="Saving…">Save</SubmitButton>
    </ActionForm>
  );
}
