import Link from "next/link";
import { Suspense } from "react";
import { requireWorkspace } from "@/lib/crm";
import { logoutAction } from "@/app/auth-actions";

async function WorkspaceNav({ params }: { params: Promise<{ ws: string }> }) {
  const { ws: wsId } = await params;
  const { user, ws } = await requireWorkspace(wsId);
  const links = [
    { href: `/app/${ws.id}/leads`, label: "Leads" },
    { href: `/app/${ws.id}/content`, label: "Content studio" },
    { href: `/app/${ws.id}/ads`, label: "Campaigns" },
    { href: `/app/${ws.id}/advisor`, label: "Advisor" },
    ...(ws.intake_id ? [{ href: `/b/${ws.intake_id}`, label: "Campaign blueprint" }] : []),
    { href: `/app/${ws.id}/settings`, label: "Settings" },
  ];
  return (
    <div className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3">
        {user.is_agency && (
          <Link href="/app" className="text-sm text-muted hover:text-ink">← All clients</Link>
        )}
        <span className="font-semibold">{ws.name}</span>
        <nav className="flex gap-4 text-sm">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="text-muted hover:text-ink">{l.label}</Link>
          ))}
        </nav>
        <form action={logoutAction} className="ml-auto">
          <button className="text-sm text-muted hover:text-ink">Log out</button>
        </form>
      </div>
    </div>
  );
}

export default function WorkspaceLayout({ children, params }: LayoutProps<"/app/[ws]">) {
  return (
    <>
      <Suspense fallback={<div className="h-12 border-b border-line bg-white" />}>
        <WorkspaceNav params={params} />
      </Suspense>
      {children}
    </>
  );
}
