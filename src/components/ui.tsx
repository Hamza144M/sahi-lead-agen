import type { LeadStatus, MessageStatus } from "@prisma/client";
import { cn } from "@/lib/utils";

export function ScoreBadge({ value, label }: { value?: number | null; label?: string }) {
  const v = value ?? null;
  const color =
    v == null
      ? "bg-zinc-100 text-zinc-500 dark:bg-zinc-800"
      : v >= 70
        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
        : v >= 45
          ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
          : "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300";
  return (
    <span className={cn("inline-flex min-w-9 items-center justify-center rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums", color)} title={label}>
      {v ?? "–"}
    </span>
  );
}

export function ScoreBar({ label, value }: { label: string; value?: number | null }) {
  const v = value ?? 0;
  const color = v >= 70 ? "bg-emerald-500" : v >= 45 ? "bg-amber-500" : "bg-red-500";
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-zinc-500">{label}</span>
        <span className="font-semibold tabular-nums">{value ?? "–"}</span>
      </div>
      <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800">
        <div className={cn("h-1.5 rounded-full", color)} style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}

const STATUS_COLORS: Record<string, string> = {
  NEW: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  QUALIFIED: "bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-100",
  CONTACTED: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  REPLIED: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  MEETING: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  WON: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  LOST: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  DISQUALIFIED: "bg-zinc-200 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-500",
  DRAFT: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  APPROVED: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  SENT: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  REJECTED: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
};

export function StatusPill({ status }: { status: LeadStatus | MessageStatus }) {
  return <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", STATUS_COLORS[status])}>{status.toLowerCase()}</span>;
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-zinc-500">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 p-10 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="text-sm text-zinc-500">{children}</div>}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn"; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-lg border px-3 py-2 text-sm",
        tone === "warn"
          ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
          : "border-brand-100 bg-brand-50 text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-100",
      )}
    >
      {children}
    </div>
  );
}
