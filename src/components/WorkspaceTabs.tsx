"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export interface NavLink {
  href: string;
  label: string;
  count?: number;
  /** Match only this exact path (for the home page). */
  exact?: boolean;
  /** One line under the label, in the "More" menu. */
  hint?: string;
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

/** Everything a first-time user doesn't need, kept one click away. */
export function MoreMenu({ links }: { links: NavLink[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // Close on navigation and on a click anywhere else.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- close the menu after moving to another page
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [open]);
  const active = links.some((l) => path === l.href || path.startsWith(`${l.href}/`));
  const count = links.reduce((a, l) => a + (l.count ?? 0), 0);
  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm ${active ? "bg-ink text-white" : "text-muted hover:bg-black/[0.04] hover:text-ink"}`}
      >
        More
        {count > 0 && <span className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold ${active ? "bg-white text-ink" : "bg-ink text-white"}`}>{count}</span>}
        <span aria-hidden className="text-[10px]">▾</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-2 w-64 rounded-2xl border border-line bg-white p-2 shadow-lg">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="flex items-start justify-between gap-2 rounded-xl px-3 py-2 hover:bg-black/[0.04]">
              <span>
                <span className="block text-sm font-medium">{l.label}</span>
                {l.hint && <span className="block text-xs text-muted">{l.hint}</span>}
              </span>
              {!!l.count && <span className="mt-0.5 min-w-5 rounded-full bg-ink px-1.5 text-center text-[11px] font-semibold text-white">{l.count}</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
