import type { Metadata } from "next";
import Image from "next/image";
import { AGENCY, TRACK_RECORD } from "@/lib/config";

export const metadata: Metadata = {
  title: `Results · ${AGENCY.displayName}`,
  description: TRACK_RECORD.line,
};

const SHOTS = [
  { src: "/results/aircone-master-campaigns.jpg", caption: "Aircond client: 858 + 925 WhatsApp chats from two campaigns" },
  { src: "/results/aircone-master-account.jpg", caption: "Aircond client: RM36,242 total ad spend" },
  { src: "/results/account-2-overview.jpg", caption: "Second aircond client: RM30,469 total ad spend" },
  { src: "/results/account-2-campaign.jpg", caption: "284 WhatsApp chats, 33,201 people reached" },
];

/** Public page (no login) linked from WhatsApp messages, since wa.me links can't carry images. */
export default function ResultsPage() {
  const wa = AGENCY.whatsapp.replace(/\D/g, "");
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <p className="text-sm font-medium text-emerald-600">{AGENCY.displayName}</p>
      <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Facebook ads results for aircond businesses in Malaysia</h1>
      <div className="mt-6 grid grid-cols-3 gap-3 [&>*]:min-w-0">
        <Stat value={TRACK_RECORD.adSpend} label="ad spend managed" />
        <Stat value={TRACK_RECORD.chats} label="customer WhatsApp chats" />
        <Stat value={TRACK_RECORD.bestCostPerChat} label="from, per chat" />
      </div>
      <p className="mt-6 text-sm text-zinc-500">Real screenshots from Meta Ads Manager.</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {SHOTS.map((s) => (
          <figure key={s.src} className="card overflow-hidden p-0">
            <Image src={s.src} alt={s.caption} width={720} height={1600} className="h-auto w-full" />
            <figcaption className="p-3 text-sm">{s.caption}</figcaption>
          </figure>
        ))}
      </div>
      <div className="card mt-8 p-5 text-center">
        <p className="font-semibold">Want the same for your aircond business?</p>
        <p className="mt-1 text-sm text-zinc-500">{AGENCY.offer}, from {AGENCY.owner}.</p>
        <a href={`https://wa.me/${wa}`} className="btn mt-4 bg-[#25D366] px-5 py-2.5 text-white hover:bg-[#1ebe5a]">
          Chat on WhatsApp
        </a>
      </div>
    </main>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="card p-3 text-center sm:p-4">
      <p className="text-lg font-bold sm:text-2xl">{value}</p>
      <p className="text-xs text-zinc-500">{label}</p>
    </div>
  );
}
