import { Suspense } from "react";
import { requireWorkspace } from "@/lib/crm";
import { navCounts } from "@/lib/overview";
import { logoutAction } from "@/app/auth-actions";
import WorkspaceTabs, { MoreMenu } from "@/components/WorkspaceTabs";
import { CelebrateHost } from "@/components/Celebrate";

async function WorkspaceNav({ params }: { params: Promise<{ ws: string }> }) {
  const { ws: wsId } = await params;
  const { ws } = await requireWorkspace(wsId);
  const counts = await navCounts(ws.id);
  const base = `/app/${ws.id}`;
  // Kept to what a first-time user needs; everything else is under "More".
  const links = [
    { href: base, label: "Home", exact: true },
    { href: `${base}/new`, label: "Run an ad" },
    { href: `${base}/leads`, label: "Leads", count: counts.newLeads },
    { href: `${base}/ads`, label: "Your ads" },
  ];
  const more = [
    { href: `${base}/advisor`, label: "Advisor", hint: "Ideas to get more leads", count: counts.openActions },
    { href: `${base}/content`, label: "Content studio", hint: "Posts and ad pictures" },
    { href: ws.intake_id ? `/b/${ws.intake_id}` : "/start", label: "Strategy", hint: "The full marketing plan" },
    { href: `${base}/summary`, label: "Summary", hint: "Everything done so far" },
    { href: `${base}/settings`, label: "Settings", hint: "Team and connections" },
  ];
  return (
    <div className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-6xl items-center gap-x-4 px-4 py-2 sm:px-6">
        <span className="hidden shrink-0 font-semibold lg:block">{ws.name}</span>
        <div className="min-w-0 flex-1">
          <WorkspaceTabs links={links} />
        </div>
        <MoreMenu links={more} />
        <form action={logoutAction} className="shrink-0">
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
      <CelebrateHost />
    </>
  );
}
