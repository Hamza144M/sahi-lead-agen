"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, LayoutDashboard, Search, Send, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/discover", label: "Find Leads", icon: Search },
  { href: "/leads", label: "CRM", icon: Users },
  { href: "/queue", label: "Outreach Queue", icon: Send },
  { href: "/knowledge", label: "Knowledge Base", icon: BookOpen },
];

export function NavLinks({ draftCount }: { draftCount: number }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition",
              active
                ? "bg-brand-600/10 text-brand-700 dark:bg-brand-500/15 dark:text-brand-100"
                : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800/60",
            )}
          >
            <Icon size={16} />
            {label}
            {href === "/queue" && draftCount > 0 && (
              <span className="ml-auto rounded-full bg-brand-600 px-1.5 text-[11px] text-white">{draftCount}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
