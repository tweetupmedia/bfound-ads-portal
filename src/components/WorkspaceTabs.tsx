"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export interface NavLink {
  href: string;
  label: string;
  count?: number;
  /** Match only this exact path (for the home page). */
  exact?: boolean;
}

/** The workspace menu: highlights the page you're on, shows counts, and scrolls sideways on phones. */
export default function WorkspaceTabs({ links }: { links: NavLink[] }) {
  const path = usePathname();
  const ref = useRef<HTMLElement>(null);
  // On a phone the menu scrolls sideways: bring the current page into view.
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [path]);
  return (
    <nav ref={ref} className="no-scrollbar flex gap-1 overflow-x-auto text-sm [mask-image:linear-gradient(to_right,black_85%,transparent)] lg:[mask-image:none]">
      {links.map((l) => {
        const active = l.exact ? path === l.href : path === l.href || path.startsWith(`${l.href}/`);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 ${active ? "bg-ink text-white" : "text-muted hover:bg-black/[0.04] hover:text-ink"}`}
          >
            {l.label}
            {!!l.count && (
              <span className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold ${active ? "bg-white text-ink" : "bg-ink text-white"}`}>{l.count}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
