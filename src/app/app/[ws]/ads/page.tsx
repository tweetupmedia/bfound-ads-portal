import Link from "next/link";
import { Suspense } from "react";
import { requireWorkspace } from "@/lib/crm";
import { query } from "@/lib/db";
import { getBlueprint } from "@/lib/store";
import { connectionToken, listConnections, listLaunches, type Connection, type Platform } from "@/lib/ads/connections";
import { googleConfigured } from "@/lib/ads/google";
import { metaConfigured } from "@/lib/ads/meta";
import { buildGooglePlan, buildMetaPlan, type CampaignSource, type PlanIssue } from "@/lib/ads/plan";
import { listDrafts } from "@/lib/drafts";
import { googlePerformance, metaPerformance, type PerfRow } from "@/lib/ads/launch";
import { chooseAccountAction, disconnectAction, enableLeadSyncAction, launchAction } from "../../ads-actions";
import ActionForm from "@/components/ActionForm";
import { Card, EmptyState, Field, PageSkeleton, Skeleton, fmtDate, inputCls } from "@/components/ui";

export const maxDuration = 120;

const LABEL: Record<Platform, string> = { google: "Google Ads", meta: "Meta (Facebook and Instagram)" };
const TABS = [
  { id: "results", label: "How they're doing" },
  { id: "launch", label: "Advanced builder" },
  { id: "accounts", label: "Connections" },
  { id: "history", label: "Created so far" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const company = () => process.env.COMPANY_NAME?.trim() || "befound";

function Issues({ issues }: { issues: PlanIssue[] }) {
  if (!issues.length) return null;
  return (
    <ul className="mt-3 space-y-1 text-sm">
      {issues.map((i, n) => (
        <li key={n} className={i.level === "blocker" ? "text-red-600" : "text-amber-700"}>
          {i.level === "blocker" ? "Must fix: " : "Note: "}
          {i.message}
        </li>
      ))}
    </ul>
  );
}

function ConnectionCard({ wsId, platform, conn, configured }: { wsId: string; platform: Platform; conn?: Connection; configured: boolean }) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold">{LABEL[platform]}</h2>
          {!configured && <p className="mt-1 text-sm text-muted">Not switched on yet. Add the {platform === "google" ? "Google Ads API" : "Meta"} keys in Vercel (see the README).</p>}
          {configured && !conn && <p className="mt-1 text-sm text-muted">Not connected.</p>}
          {conn?.status === "active" && (
            <p className="mt-1 text-sm">
              Using <b>{conn.account_name}</b> <span className="text-muted">({conn.account_id}{conn.currency ? `, ${conn.currency}` : ""})</span>
              {conn.page_name && <> · Page <b>{conn.page_name}</b></>}
            </p>
          )}
        </div>
        {conn?.fromEnv && <span className="shrink-0 text-xs text-muted">Set in Vercel</span>}
        {configured && !conn?.fromEnv && (
          <div className="flex shrink-0 gap-3 text-sm">
            <a href={`/api/oauth/${platform}/start?ws=${wsId}`} className="rounded-full bg-ink px-4 py-1.5 font-semibold text-white hover:bg-black">
              {conn ? "Reconnect" : "Connect"}
            </a>
            {conn && (
              <form action={disconnectAction.bind(null, wsId, platform)}>
                <button className="py-1.5 text-muted hover:text-ink">Disconnect</button>
              </form>
            )}
          </div>
        )}
      </div>
      {conn?.fromEnv && platform === "meta" && conn.page_id && (
        <ActionForm action={enableLeadSyncAction.bind(null, wsId)} submitLabel="Turn on lead form sync" pendingLabel="Connecting…" className="mt-2" />
      )}
      {conn && !conn.fromEnv && (conn.status === "choose_account" || conn.status === "active") && (
        <ActionForm action={chooseAccountAction.bind(null, wsId, platform)} submitLabel={conn.status === "active" ? "Change account" : "Use this account"} className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Ad account">
            <select name="account" defaultValue={conn.account_id ?? ""} className={inputCls} required>
              <option value="" disabled>Choose…</option>
              {(conn.choices.accounts ?? []).map((a) => (
                <option key={a.id} value={a.id}>{a.name} ({a.id})</option>
              ))}
            </select>
          </Field>
          {platform === "meta" && (
            <Field label="Facebook Page (for lead ads)">
              <select name="page" defaultValue={conn.page_id ?? ""} className={inputCls}>
                <option value="">None</option>
                {(conn.choices.pages ?? []).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </Field>
          )}
          {(conn.choices.accounts ?? []).length === 0 && <p className="text-sm text-red-600 sm:col-span-2">No ad accounts were found for this login.</p>}
        </ActionForm>
      )}
    </Card>
  );
}

async function Performance({ wsId, conns }: { wsId: string; conns: Connection[] }) {
  const leads = await query<{ campaign: string; n: number }>(
    `SELECT lower(campaign) AS campaign, count(*)::int AS n FROM bf_leads WHERE workspace_id = $1 AND campaign IS NOT NULL
     AND created_at > now() - interval '30 days' GROUP BY lower(campaign)`,
    [wsId],
  );
  const crm = new Map(leads.map((l) => [l.campaign, l.n]));
  const sections: { platform: Platform; currency: string; rows?: PerfRow[]; error?: string }[] = [];
  for (const c of conns.filter((c) => c.status === "active" && c.account_id)) {
    try {
      const token = connectionToken(c);
      const rows = c.platform === "google" ? await googlePerformance(token, c.account_id!) : await metaPerformance(token, c.account_id!);
      sections.push({ platform: c.platform, currency: c.currency ?? "", rows });
    } catch (e) {
      sections.push({ platform: c.platform, currency: c.currency ?? "", error: (e as Error).message });
    }
  }
  if (!sections.length)
    return (
      <div className="mt-4">
        <EmptyState title="no results yet." text="Connect Google Ads or Facebook and Instagram, and what your ads spent and the leads they brought in show up here." href={`/app/${wsId}/ads?tab=accounts`} cta="Connect an account" />
      </div>
    );
  const money = (n: number, cur: string) => `${cur} ${n.toLocaleString("en", { maximumFractionDigits: 2 })}`.trim();
  return (
    <div className="mt-3 space-y-6">
      {sections.map((s) => (
        <div key={s.platform}>
          <h3 className="text-sm font-semibold">{LABEL[s.platform]}</h3>
          {s.error && <p className="mt-1 text-sm text-red-600">Couldn&apos;t load results: {s.error}</p>}
          {s.rows && s.rows.length === 0 && <p className="mt-1 text-sm text-muted">No campaign activity in the last 30 days.</p>}
          {s.rows && s.rows.length > 0 && (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-muted">
                  <tr>
                    <th className="py-2 pr-3">Ad</th><th className="pr-3 text-right">Spent</th><th className="pr-3 text-right">Clicks</th>
                    <th className="pr-3 text-right">Leads (per Google/Meta)</th><th className="pr-3 text-right">Leads in portal</th><th className="text-right">Cost per lead</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {s.rows.map((r) => {
                    const crmLeads = [...crm].filter(([k]) => r.name.toLowerCase().startsWith(k) || k.startsWith(r.name.toLowerCase())).reduce((a, [, n]) => a + n, 0);
                    const best = crmLeads || r.platformLeads;
                    return (
                      <tr key={r.name}>
                        <td className="py-2 pr-3">{r.name}{r.status && <span className="ml-2 text-xs text-muted">{r.status === "ENABLED" ? "on" : r.status === "PAUSED" ? "off" : r.status.toLowerCase()}</span>}</td>
                        <td className="pr-3 text-right">{money(r.spend, s.currency)}</td>
                        <td className="pr-3 text-right">{r.clicks.toLocaleString("en")}</td>
                        <td className="pr-3 text-right">{Math.round(r.platformLeads)}</td>
                        <td className="pr-3 text-right">{crmLeads}</td>
                        <td className="text-right font-semibold">{best ? money(r.spend / best, s.currency) : "–"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}
      <p className="text-xs text-muted">Last 30 days. Cost per lead is what was spent divided by the leads that came in.</p>
    </div>
  );
}

async function AdsContent({ params, searchParams }: { params: PageProps<"/app/[ws]/ads">["params"]; searchParams: PageProps<"/app/[ws]/ads">["searchParams"] }) {
  const { ws: wsId } = await params;
  const sp = await searchParams;
  const { ws } = await requireWorkspace(wsId);
  const [conns, launches, rec, drafts] = await Promise.all([
    listConnections(ws.id),
    listLaunches(ws.id),
    ws.intake_id ? getBlueprint(ws.intake_id) : null,
    listDrafts(ws.id),
  ]);
  const byPlatform = Object.fromEntries(conns.map((c) => [c.platform, c])) as Partial<Record<Platform, Connection>>;
  // Plan to show: ?plan=<draft id> or ?plan=blueprint; by default the newest advisor draft, else the blueprint.
  const wanted = typeof sp.plan === "string" ? sp.plan : drafts[0]?.id ?? "blueprint";
  const draft = wanted === "blueprint" ? undefined : drafts.find((d) => d.id === wanted);
  const sourceId = draft ? draft.id : "blueprint";
  const bp: CampaignSource | undefined = draft ? draft.data : rec?.blueprint;
  const what = draft ? "draft" : "blueprint";
  const gPlan = bp ? buildGooglePlan(bp) : null;
  const mPlan = bp ? buildMetaPlan(bp) : null;
  const err = typeof sp.error === "string" ? sp.error : null;

  const activeCount = conns.filter((c) => c.status === "active").length;
  // Which tab: ?tab=..., else the one that fits why you came (a new plan, a connection result), else results.
  const tab: TabId =
    typeof sp.tab === "string" && TABS.some((t) => t.id === sp.tab)
      ? (sp.tab as TabId)
      : typeof sp.plan === "string"
        ? "launch"
        : err || typeof sp.connected === "string" || activeCount === 0
          ? "accounts"
          : "results";

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-4xl font-bold lowercase tracking-tight">your ads.</h1>
        <Link href={`/app/${ws.id}/new`} className="rounded-full bg-ink px-5 py-2 text-sm font-semibold text-white hover:bg-black">Run an ad</Link>
      </div>
      <p className="mt-2 text-muted">How {company()}&apos;s ads on Google, Facebook and Instagram are doing. New ads are always created switched off, so nothing is spent until you switch them on.</p>
      {err && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{err === "not_configured" ? "That platform isn't switched on yet." : `Connection failed: ${err}`}</p>}
      {typeof sp.connected === "string" && <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">Connected. Pick which ad account to use.</p>}

      <div className="no-scrollbar mt-6 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/app/${ws.id}/ads?tab=${t.id}${t.id === "launch" && typeof sp.plan === "string" ? `&plan=${sp.plan}` : ""}`}
            className={`-mb-px shrink-0 border-b-2 px-4 py-2 text-sm ${tab === t.id ? "border-ink font-semibold text-ink" : "border-transparent text-muted hover:text-ink"}`}
          >
            {t.label}
            {t.id === "accounts" && activeCount < 2 && <span className="ml-1.5 rounded-full bg-black/[0.06] px-1.5 text-[11px]">{activeCount}/2</span>}
            {t.id === "history" && launches.length > 0 && <span className="ml-1.5 rounded-full bg-black/[0.06] px-1.5 text-[11px]">{launches.length}</span>}
          </Link>
        ))}
      </div>
      {tab === "results" && (
        <>
      <Suspense fallback={<div className="mt-3 space-y-3"><Skeleton className="h-6 w-40" /><Skeleton className="h-40" /></div>}>
        <Performance wsId={ws.id} conns={conns} />
      </Suspense>

        </>
      )}
      {tab === "launch" && (
        <>
            {(drafts.length > 0 || ws.intake_id) && (
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {drafts.map((d) => (
            <Link key={d.id} href={`/app/${ws.id}/ads?tab=launch&plan=${d.id}`} className={`rounded-full border px-3 py-1 ${d.id === sourceId ? "border-ink bg-ink text-white" : "border-line"}`}>
              {d.title} · {fmtDate(d.created_at)}
            </Link>
          ))}
          {ws.intake_id && (
            <Link href={`/app/${ws.id}/ads?tab=launch&plan=blueprint`} className={`rounded-full border px-3 py-1 ${sourceId === "blueprint" ? "border-ink bg-ink text-white" : "border-line"}`}>
              Strategy blueprint
            </Link>
          )}
        </div>
      )}
      <p className="mt-3 rounded-xl bg-black/[0.04] p-3 text-sm">This page is for experts and shows every setting. The easy way is <Link className="font-semibold underline" href={`/app/${ws.id}/new`}>Run an ad</Link>. Bigger plans come from the <Link className="underline" href={`/app/${ws.id}/advisor`}>Advisor</Link>.</p>
      {draft && (
        <Card className="mt-4">
          <h3 className="font-semibold">{draft.title}</h3>
          <p className="mt-1 text-sm">{draft.data.why}</p>
          {draft.data.beforeLaunch.length > 0 && (
            <>
              <div className="mt-3 text-xs font-semibold uppercase text-muted">Before you switch these on</div>
              <ul className="mt-1 list-disc pl-5 text-sm">{draft.data.beforeLaunch.map((b, i) => <li key={i}>{b}</li>)}</ul>
            </>
          )}
        </Card>
      )}
      {!draft && !ws.intake_id && <p className="mt-2 text-sm text-muted">No strategy yet. <Link className="underline" href="/start">Write the brief</Link> to get a launch plan.</p>}
      {!draft && ws.intake_id && !bp && <p className="mt-2 text-sm text-muted">The blueprint is {rec?.status === "failed" ? "not available (generation failed)" : "still being written"}. <Link className="underline" href={`/b/${ws.intake_id}`}>Open it</Link>.</p>}

      {gPlan && (
        <Card className="mt-4">
          <h3 className="font-semibold">Google Ads</h3>
          {gPlan.campaigns.length === 0 && <p className="mt-1 text-sm text-muted">No Google Search campaigns in this {what}.</p>}
          <ul className="mt-2 space-y-3 text-sm">
            {gPlan.campaigns.map((c) => (
              <li key={c.name}>
                <b>{c.name}</b> · Search · {c.dailyBudget ?? "?"}/day · {c.bidStrategy === "MAXIMIZE_CLICKS" ? "maximise clicks" : "maximise conversions"}
                <div className="text-muted">
                  {c.adGroups.length} ad groups, {c.adGroups.reduce((a, g) => a + g.keywords.length, 0)} keywords, {c.negatives.length} negatives · {c.locations.join(", ")} · {c.languages.join(", ")}
                </div>
              </li>
            ))}
          </ul>
          {gPlan.skipped.length > 0 && <ul className="mt-2 text-sm text-muted">{gPlan.skipped.map((s) => <li key={s}>Not pushed: {s}</li>)}</ul>}
          <Issues issues={gPlan.issues} />
          {byPlatform.google?.status === "active" && gPlan.campaigns.length > 0 && (
            <ActionForm action={launchAction.bind(null, ws.id, "google")} submitLabel="Push to Google Ads (paused)" pendingLabel="Creating campaigns…" className="mt-4 border-t border-line pt-4">
              <input type="hidden" name="source" value={sourceId} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="confirm" /> I&apos;ve reviewed this plan. Create it in {byPlatform.google.account_name}, paused.
              </label>
            </ActionForm>
          )}
        </Card>
      )}

      {mPlan && (
        <Card className="mt-4">
          <h3 className="font-semibold">Meta</h3>
          {mPlan.campaigns.length === 0 && <p className="mt-1 text-sm text-muted">No Meta campaigns in this {what}.</p>}
          <ul className="mt-2 space-y-3 text-sm">
            {mPlan.campaigns.map((c) => (
              <li key={c.name}>
                <b>{c.name}</b> · {c.objective.replace("OUTCOME_", "").toLowerCase()}
                <div className="text-muted">
                  {c.adSets.map((a) => `${a.name} (${a.dailyBudget ?? "?"}/day, ${a.locations.join(", ")}, ${a.advantageAudience ? "Advantage+ audience" : `ages ${a.ageMin}-${a.ageMax}`})`).join(" · ")}
                </div>
                {c.ads.length > 0 && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-muted">{c.ads.length} ad(s) to finish in Ads Manager</summary>
                    <ul className="mt-2 space-y-2">
                      {c.ads.map((ad) => (
                        <li key={ad.name} className="rounded-lg bg-black/[0.03] p-3">
                          <b>{ad.name}</b>: {ad.headline} · {ad.callToAction}
                          <div className="mt-1">{ad.primaryText}</div>
                          <div className="mt-1 text-muted">Creative: {ad.creativeBrief}</div>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
          <Issues issues={mPlan.issues} />
          <p className="mt-3 text-xs text-muted">Campaigns and ad sets are created for you. The ads themselves need your images or videos, so they&apos;re finished in Ads Manager using the copy above (or creatives from the content studio).</p>
          {byPlatform.meta?.status === "active" && mPlan.campaigns.length > 0 && (
            <ActionForm action={launchAction.bind(null, ws.id, "meta")} submitLabel="Push to Meta (paused)" pendingLabel="Creating campaigns…" className="mt-4 border-t border-line pt-4">
              <input type="hidden" name="source" value={sourceId} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="confirm" /> I&apos;ve reviewed this plan. Create it in {byPlatform.meta.account_name}, paused.
              </label>
            </ActionForm>
          )}
        </Card>
      )}

        </>
      )}
      {tab === "accounts" && (
        <>
      <div className="mt-4 grid gap-4">
        <ConnectionCard wsId={ws.id} platform="google" conn={byPlatform.google} configured={googleConfigured()} />
        <ConnectionCard wsId={ws.id} platform="meta" conn={byPlatform.meta} configured={metaConfigured()} />
      </div>

        </>
      )}
      {tab === "history" && (
        <>
      {launches.length === 0 && <div className="mt-3"><EmptyState title="nothing created yet." text="Ads you create are listed here." href={`/app/${ws.id}/new`} cta="Run an ad" /></div>}
      <ul className="mt-3 space-y-3">
        {launches.map((l) => (
          <li key={l.id}>
            <Card>
              <div className="text-sm">
                <b>{LABEL[l.platform]}</b> · {l.status === "failed" ? <span className="text-red-600">didn&apos;t work</span> : "created, switched off"} · {fmtDate(l.created_at)}
                {l.user_name && <span className="text-muted"> · by {l.user_name}</span>}
              </div>
              {l.summary.error && <p className="mt-1 text-sm text-red-600">{l.summary.error}</p>}
              <ul className="mt-1 text-sm">{l.summary.created.map((c) => <li key={c}>{c}</li>)}</ul>
              {l.summary.warnings.length > 0 && <ul className="mt-1 text-sm text-muted">{l.summary.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
            </Card>
          </li>
        ))}
      </ul>
        </>
      )}
    </div>
  );
}

export default function AdsPage(props: PageProps<"/app/[ws]/ads">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdsContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
