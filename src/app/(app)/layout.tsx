import Image from "next/image";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { auth, signOut } from "@/auth";
import { prisma } from "@/lib/prisma";
import { AGENCY } from "@/lib/config";
import { NavLinks } from "@/components/Sidebar";
import { ThemeToggle } from "@/components/ThemeToggle";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  // Never let the badge count take the whole app down; the page itself will show any DB error.
  const drafts = await prisma.outreachMessage.count({ where: { status: "DRAFT" } }).catch(() => 0);

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="border-b border-zinc-200 bg-white p-3 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-r md:border-b-0 md:p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-3 flex items-center justify-between md:mb-6">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">S</div>
            <div className="leading-tight">
              <p className="text-sm font-semibold">SAHI Lead Agent</p>
              <p className="text-[11px] text-zinc-500">{AGENCY.name}</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
        <NavLinks draftCount={drafts} />
        <div className="mt-6 hidden items-center gap-2 border-t border-zinc-200 pt-4 md:flex dark:border-zinc-800">
          {session.user.image && <Image src={session.user.image} alt="" width={28} height={28} className="rounded-full" />}
          <span className="min-w-0 flex-1 truncate text-xs text-zinc-500">{session.user.email}</span>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button aria-label="Sign out" className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
              <LogOut size={14} />
            </button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
