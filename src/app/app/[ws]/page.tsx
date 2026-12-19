import Link from "next/link";
import { Suspense } from "react";
import { minsLabel, minutesSince, replyStats, requireWorkspace, waitLabel } from "@/lib/crm";
import { scoreHistory } from "@/lib/score";
import { connectionToken, listConnections, type Connection } from "@/lib/ads/connections";
import { googlePerformance, metaPerformance } from "@/lib/ads/launch";
import { leadsByWeek, planProgress, setupSteps } from "@/lib/overview";
import { Card, ProgressRing, ScoreBadge, Skeleton, Sparkline } from "@/components/ui";

export const maxDuration = 60;

const money = (n: number, cur: string) => `${cur} ${n.toLocaleString("en", { maximumFractionDigits: 0 })}`.trim();

/** Spend and cost per lead from the ad accounts, last 30 days. Loads after the rest of the page. */
async function AdNumbers({ conns }: { conns: Connection[] }) {
  const active = conns.filter((c) => c.status === "active" && c.account_id);
  if (!active.length)
    return (
      <Card className="text-sm text-muted">
        No ad account connected yet, so spend and cost per lead will show here once one is.
      </Card>
    );
  const rows = await Promise.all(
    active.map(async (c) => {
      try {
        const token = connectionToken(c);
        const r = c.platform === "google" ? await googlePerformance(token, c.account_id!) : await metaPerformance(token, c.account_id!);
        const spend = r.reduce((a, x) => a + x.spend, 0);
        const leads = r.reduce((a, x) => a + x.platformLeads, 0);
        return { c, spend, leads, error: null as string | null };
      } catch (e) {
        return { c, spend: 0, leads: 0, error: (e as Error).message };
      }
    }),
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {rows.map(({ c, spend, leads, error }) => (
        <Card key={c.platform}>
          <div className="text-sm text-muted">{c.platform === "google" ? "Google Ads" : "Meta"} · last 30 days</div>
          {error ? (
            <p className="mt-2 text-sm text-red-600">Couldn&apos;t load: {error}</p>
          ) : (
            <div className="mt-2 grid grid-cols-3 gap-2">
              <div><div className="text-2xl font-bold">{money(spend, c.currency ?? "")}</div><div className="text-xs text-muted">spend</div></div>
              <div><div className="text-2xl font-bold">{Math.round(leads)}</div><div className="text-xs text-muted">leads</div></div>
              <div><div className="text-2xl font-bold">{leads ? money(spend / leads, c.currency ?? "") : "–"}</div><div className="text-xs text-muted">per lead</div></div>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

export default async function HomePage({ params }: PageProps<"/app/[ws]">) {
  const { ws: wsId } = await params;
  const { ws, user } = await requireWorkspace(wsId);
  const [steps, plan, leads, conns, reply, history] = await Promise.all([setupSteps(ws), planProgress(ws.id), leadsByWeek(ws.id), listConnections(ws.id), replyStats(ws.id), scoreHistory(ws.id)]);
  const base = `/app/${ws.id}`;
  const setupDone = steps.filter((s) => s.done).length;
  const nextUp = plan ? plan.actions.filter((a) => a.status !== "done").slice(0, 3) : [];
  const firstName = user.name?.split(" ")[0];
  const delta = leads.thisWeek - leads.lastWeek;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-4xl font-bold lowercase tracking-tight">{firstName ? `hi ${firstName.toLowerCase()}.` : "today."}</h1>
      <p className="mt-2 text-muted">Where things stand and what to do next.</p>

      <div className="mt-6 flex flex-col gap-4 rounded-3xl bg-ink p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div>
          <div className="text-2xl font-bold tracking-tight">Run an ad on Google, Facebook and Instagram.</div>
          <p className="mt-1 text-white/70">Answer four quick questions. Claude writes the ad, you check it, and nothing is spent until you switch it on.</p>
        </div>
        <Link href={`${base}/new`} className="shrink-0 self-start rounded-full bg-white px-6 py-3 font-semibold text-ink hover:bg-white/90 sm:self-auto">Run an ad</Link>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <Link href={`${base}/leads`} className="block">
          <Card className="h-full hover:border-ink">
            <div className="text-sm text-muted">Leads this week</div>
            <div className="text-4xl font-bold">{leads.thisWeek}</div>
            <div className="text-xs text-muted">{delta === 0 ? "same as last week" : `${delta > 0 ? "+" : ""}${delta} vs last week`}</div>
          </Card>
        </Link>
        <Link href={`${base}/leads?stage=new`} className="block">
          <Card className={`h-full hover:border-ink ${reply.oldest && minutesSince(reply.oldest) > 60 ? "border-red-300" : ""}`}>
            <div className="text-sm text-muted">Waiting for a reply</div>
            <div className="text-4xl font-bold">{leads.newLeads}</div>
            <div className="text-xs text-muted">
              {reply.oldest ? <span className={minutesSince(reply.oldest) > 60 ? "font-semibold text-red-700" : "font-semibold"}>oldest waiting {waitLabel(reply.oldest)}</span> : "everyone has been contacted"}
              {reply.medianMins != null && ` · usual reply ${minsLabel(reply.medianMins)}`}
            </div>
          </Card>
        </Link>
        <Link href={`${base}/advisor`} className="col-span-2 block sm:col-span-1">
          <Card className="flex h-full items-center gap-4 hover:border-ink">
            {plan ? <ProgressRing done={plan.done} total={plan.total} /> : <div className="text-4xl font-bold">–</div>}
            <div>
              <div className="text-sm text-muted">Ideas to get more leads</div>
              <div className="font-semibold">{plan ? `${plan.done} of ${plan.total} done` : "Ask the Advisor"}</div>
              {plan && (
                <div className="text-xs text-muted">
                  health score <ScoreBadge base={plan.score.base} now={plan.score.now} size="sm" />
                </div>
              )}
            </div>
            <div className="ml-auto hidden lg:block">
              <Sparkline values={history.map((h) => h.score)} width={64} height={28} />
            </div>
          </Card>
        </Link>
      </div>

      <div className="mt-4">
        <Suspense fallback={<div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-28" /><Skeleton className="h-28" /></div>}>
          <AdNumbers conns={conns} />
        </Suspense>
      </div>

      <div className={`mt-8 grid gap-6 ${setupDone < steps.length ? "lg:grid-cols-[1.3fr_1fr]" : ""}`}>
        <section>
          <h2 className="text-2xl font-bold lowercase tracking-tight">ideas to get more leads.</h2>
          {!plan ? (
            <Card className="mt-3">
              <p className="text-sm">The Advisor looks at your leads and ad results, then suggests a few simple things to get more leads. They&apos;ll show here.</p>
              <Link href={`${base}/advisor`} className="mt-3 inline-block rounded-full bg-ink px-5 py-2 text-sm font-semibold text-white">Get ideas</Link>
            </Card>
          ) : nextUp.length === 0 ? (
            <Card className="mt-3">
              <p className="font-semibold">Every action in the plan is done. 🎉</p>
              <p className="mt-1 text-sm text-muted">See it all on the <Link href={`${base}/summary`} className="underline">summary</Link>, or ask the Advisor for a fresh plan.</p>
            </Card>
          ) : (
            <ol className="mt-3 space-y-3">
              {nextUp.map((a) => (
                <li key={a.index}>
                  <Link href={`${base}/advisor?step=${a.index}`} className="block">
                    <Card className="flex items-start gap-3 hover:border-ink">
                      <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs ${a.status === "ready" ? "border-ink" : "border-line"}`}>{a.index + 1}</span>
                      <div className="min-w-0">
                        <div className="font-medium">{a.title}</div>
                        <div className="mt-0.5 text-xs text-muted">
                          {a.impact} impact · {a.area} · {a.effort} · {a.status === "ready" ? "ready to put live" : a.when.toLowerCase()}
                        </div>
                      </div>
                      <span className="ml-auto text-muted">→</span>
                    </Card>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>

        {setupDone < steps.length && (
        <section>
          <div className="flex items-end justify-between">
            <h2 className="text-2xl font-bold lowercase tracking-tight">getting started.</h2>
            <span className="text-sm text-muted">{setupDone} of {steps.length}</span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-black/10">
            <div className="h-1.5 rounded-full bg-ink transition-all" style={{ width: `${(setupDone / steps.length) * 100}%` }} />
          </div>
          <Card className="mt-3 p-2">
            <ul>
              {steps.map((s) => (
                <li key={s.label}>
                  <Link href={s.href} className="flex items-start gap-3 rounded-xl px-3 py-2 hover:bg-black/[0.03]">
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${s.done ? "border-ink bg-ink text-white" : "border-line"}`}>{s.done ? "✓" : ""}</span>
                    <span className="min-w-0">
                      <span className={`block text-sm ${s.done ? "text-muted line-through" : "font-medium"}`}>{s.label}</span>
                      {!s.done && <span className="block text-xs text-muted">{s.hint}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </section>
        )}
      </div>
    </div>
  );
}
