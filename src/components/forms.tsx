"use client";

import { useActionState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import type { ActionResult } from "@/app/actions";
import { cn } from "@/lib/utils";

export function SubmitButton({ children, className, pendingText }: { children: React.ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className ?? "btn-primary"}>
      {pending && <Loader2 size={14} className="animate-spin" />}
      {pending ? pendingText ?? "Working…" : children}
    </button>
  );
}

export function ResultText({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  return <p className={cn("text-sm", state.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>{state.message}</p>;
}

/** A <form> wired to a server action with pending + result feedback. */
export function ActionForm({
  action,
  children,
  className,
}: {
  action: (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;
  children: React.ReactNode;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className={className}>
      {children}
      <div className="mt-2">
        <ResultText state={state} />
      </div>
    </form>
  );
}

/** A button that calls a server action directly (no form fields). */
export function ActionButton({
  action,
  children,
  className,
  confirm,
  onDone,
}: {
  action: () => Promise<ActionResult>;
  children: React.ReactNode;
  className?: string;
  confirm?: string;
  onDone?: (r: ActionResult) => void;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className={className ?? "btn-secondary"}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const r = await action();
          onDone?.(r);
          if (!r.ok) window.alert(r.message);
        });
      }}
    >
      {pending && <Loader2 size={14} className="animate-spin" />}
      {children}
    </button>
  );
}
