"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Check, Loader2, MessageCircle, X } from "lucide-react";
import { approveWhatsAppAction, markSentAction, prepareWhatsAppAction, reviewDraftAction } from "@/app/actions";
import { cn } from "@/lib/utils";

type Step = "closed" | "loading" | "edit" | "opened" | "done";

/**
 * One button for the whole WhatsApp flow:
 * click → message is written (or the open one is loaded) → you edit it →
 * "Approve & open WhatsApp" opens the chat with the text filled in → you press send in
 * WhatsApp → "Yes, I sent it" logs it. Nothing is ever sent automatically.
 */
export function WhatsAppButton({
  leadId,
  businessName,
  hasPhone,
  size = "md",
}: {
  leadId: string;
  businessName: string;
  hasPhone: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("closed");
  const [error, setError] = useState<string | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [number, setNumber] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    if (step === "closed") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function close() {
    setStep("closed");
    setError(null);
    router.refresh();
  }

  function openComposer() {
    setStep("loading");
    setError(null);
    start(async () => {
      const r = await prepareWhatsAppAction(leadId);
      if (!r.ok) {
        setError(r.message);
        setStep("edit");
        return;
      }
      setId(r.id);
      setBody(r.body);
      setNumber(r.number);
      setStep("edit");
    });
  }

  const waLink = number ? `https://wa.me/${number}?text=${encodeURIComponent(body)}` : null;

  if (!hasPhone) {
    return (
      <span title="No phone number for this business" className={cn("btn cursor-not-allowed bg-zinc-100 text-zinc-400 dark:bg-zinc-800", sizeClass(size))}>
        <MessageCircle size={size === "sm" ? 13 : 16} /> {size === "sm" ? "" : "No phone"}
      </span>
    );
  }

  return (
    <>
      <button type="button" onClick={openComposer} className={cn("btn bg-[#25D366] text-white hover:bg-[#1ebe5a]", sizeClass(size))}>
        <MessageCircle size={size === "sm" ? 13 : 16} /> WhatsApp
      </button>

      {step !== "closed" && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={close}>
          <div className="card w-full max-w-lg rounded-b-none p-5 sm:rounded-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white">
                <MessageCircle size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{businessName}</p>
                <p className="text-xs text-zinc-500">{number ? `+${number}` : "WhatsApp message"}</p>
              </div>
              <button aria-label="Close" onClick={close} className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                <X size={16} />
              </button>
            </div>

            {step === "loading" && (
              <div className="flex items-center gap-2 py-10 text-sm text-zinc-500">
                <Loader2 size={16} className="animate-spin" /> Writing your message…
              </div>
            )}

            {error && <p className="mb-3 rounded-lg bg-red-50 p-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}

            {step === "edit" && id && (
              <>
                <p className="mb-1 text-xs text-zinc-500">Check the message and change anything you like:</p>
                <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={12} className="input text-[15px] leading-relaxed" />
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  {waLink ? (
                    <a
                      href={waLink}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => {
                        // The link opens WhatsApp right away; approval is saved in the background.
                        start(async () => {
                          const r = await approveWhatsAppAction(id, body);
                          if (!r.ok) setError(r.message);
                        });
                        setStep("opened");
                      }}
                      className="btn flex-1 bg-[#25D366] py-3 text-base text-white hover:bg-[#1ebe5a]"
                    >
                      <MessageCircle size={18} /> Approve &amp; open WhatsApp
                    </a>
                  ) : (
                    <p className="flex-1 text-sm text-amber-600">This phone number doesn&apos;t look valid. Fix it on the lead page.</p>
                  )}
                  <button
                    type="button"
                    disabled={pending}
                    className="btn-secondary py-3"
                    onClick={() =>
                      start(async () => {
                        await reviewDraftAction(id, "REJECTED");
                        close();
                      })
                    }
                  >
                    Skip this lead
                  </button>
                </div>
                <p className="mt-3 text-xs text-zinc-500">WhatsApp opens with this text filled in. Nothing is sent until you press send in WhatsApp.</p>
              </>
            )}

            {step === "opened" && id && (
              <div className="py-4 text-center">
                <p className="font-medium">Did you press send in WhatsApp?</p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    disabled={pending}
                    className="btn-primary flex-1 py-3 text-base"
                    onClick={() =>
                      start(async () => {
                        await approveWhatsAppAction(id, body);
                        const r = await markSentAction(id);
                        if (!r.ok) setError(r.message);
                        else setStep("done"); // the list may refresh and close this window; either way it's logged
                      })
                    }
                  >
                    {pending ? <Loader2 size={16} className="animate-spin" /> : <Check size={18} />} Yes, I sent it
                  </button>
                  {waLink && (
                    <a href={waLink} target="_blank" rel="noreferrer" className="btn-secondary py-3">
                      Open WhatsApp again
                    </a>
                  )}
                  <button type="button" className="btn-secondary py-3" onClick={close}>
                    Not yet
                  </button>
                </div>
              </div>
            )}

            {step === "done" && (
              <div className="py-6 text-center">
                <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15">
                  <Check size={20} />
                </div>
                <p className="font-medium">Logged as sent</p>
                <p className="mt-1 text-sm text-zinc-500">Follow-up reminder set for 3 days from now.</p>
                <button type="button" className="btn-primary mt-4" onClick={close}>
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function sizeClass(size: "sm" | "md" | "lg") {
  return size === "sm" ? "px-2 py-1 text-xs" : size === "lg" ? "px-4 py-2.5 text-base" : "";
}
