import { Suspense } from "react";
import { requireWorkspace } from "@/lib/crm";
import { listConnections } from "@/lib/ads/connections";
import { quickAdDefaults, SUGGESTED_DAILY } from "@/lib/quick-ad";
import { createQuickAdAction } from "../../quick-ad-actions";
import AdWizard from "@/components/AdWizard";
import { PageSkeleton } from "@/components/ui";

export const maxDuration = 300;

async function NewAd({ params }: { params: PageProps<"/app/[ws]/new">["params"] }) {
  const { ws: wsId } = await params;
  const { ws } = await requireWorkspace(wsId);
  const [conns, d] = await Promise.all([listConnections(ws.id), quickAdDefaults(ws)]);
  const live = (p: "google" | "meta") => conns.some((c) => c.platform === p && c.status === "active" && c.account_id);
  const currency = conns.find((c) => c.currency)?.currency ?? "USD";
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-4xl font-bold lowercase tracking-tight">run an ad.</h1>
      <p className="mt-2 text-muted">Answer four quick questions. Claude writes the ad, you check it, and it&apos;s created switched off so nothing is spent until you&apos;re ready.</p>
      <div className="mt-10">
        <AdWizard
          action={createQuickAdAction.bind(null, ws.id)}
          connected={{ google: live("google"), meta: live("meta") }}
          currency={currency}
          suggestedBudget={SUGGESTED_DAILY}
          services={d.services}
          locations={d.locations}
          website={d.website}
          customers={d.customers}
          privacyUrl={d.privacyUrl}
          settingsHref={`/app/${ws.id}/ads?tab=accounts`}
        />
      </div>
    </div>
  );
}

export default function NewAdPage(props: PageProps<"/app/[ws]/new">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewAd params={props.params} />
    </Suspense>
  );
}
