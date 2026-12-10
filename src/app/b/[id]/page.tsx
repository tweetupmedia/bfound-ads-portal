import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getBlueprint, getSubmission } from "@/lib/store";
import BlueprintPoller from "@/components/BlueprintPoller";
import RegenerateButton from "@/components/RegenerateButton";
import type { Blueprint } from "@/lib/blueprint-schema";

export const metadata: Metadata = { title: "Campaign blueprint | befound ads", robots: { index: false } };

export default function BlueprintPage(props: PageProps<"/b/[id]">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-6 py-16 text-muted">Loading blueprint...</div>}>
      <BlueprintContent {...props} />
    </Suspense>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="text-2xl font-bold lowercase tracking-tight text-ink">{title}.</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-white p-5 ${className}`}>{children}</div>;
}

function Pill({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-medium text-ink">{children}</span>;
}

function Copy({ text, max }: { text: string; max: number }) {
  const over = text.length > max;
  return (
    <li className="flex items-start justify-between gap-3">
      <span>{text}</span>
      <span className={`shrink-0 font-mono text-xs ${over ? "font-semibold text-red-600" : "text-muted"}`}>
        {text.length}/{max}
      </span>
    </li>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
      {items.map((i) => (
        <li key={i}>{i}</li>
      ))}
    </ul>
  );
}

function BlueprintBody({ bp }: { bp: Blueprint }) {
  const { summary, strategy, google, meta, tracking, kpis } = bp;
  return (
    <>
      <Section title="snapshot">
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <h3 className="font-semibold">The business</h3>
            <p className="mt-2 text-sm text-muted">{summary.businessSnapshot}</p>
          </Card>
          <Card>
            <h3 className="font-semibold">Our angle</h3>
            <p className="mt-2 text-sm text-muted">{summary.positioning}</p>
          </Card>
          <Card>
            <h3 className="mb-2 font-semibold">Key insights</h3>
            <List items={summary.keyInsights} />
          </Card>
          <Card>
            <h3 className="mb-2 font-semibold">Assumptions to confirm</h3>
            <List items={summary.assumptions} />
          </Card>
        </div>
      </Section>

      <Section title="strategy">
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <Pill>{strategy.recommendedPlatforms}</Pill>
            <Pill>Budget {strategy.monthlyBudget} / month</Pill>
          </div>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-black/5">
            <div className="bg-ink" style={{ width: `${strategy.googleSharePercent}%` }} />
            <div className="bg-black/30" style={{ width: `${strategy.metaSharePercent}%` }} />
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted">
            <span>Google {strategy.googleSharePercent}%</span>
            <span>Meta {strategy.metaSharePercent}%</span>
          </div>
          <p className="mt-4 text-sm text-muted">{strategy.rationale}</p>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {strategy.phases.map((p) => (
              <div key={p.name} className="rounded-xl bg-black/[0.03] p-3 text-sm">
                <div className="font-semibold">{p.name}</div>
                <div className="text-xs text-muted">{p.timing}</div>
                <p className="mt-1 text-muted">{p.focus}</p>
              </div>
            ))}
          </div>
        </Card>
      </Section>

      {google.campaigns.length > 0 && (
        <Section title="google ads">
          <div className="space-y-6">
            {google.campaigns.map((c) => (
              <Card key={c.name}>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="mr-2 text-lg font-semibold">{c.name}</h3>
                  <Pill>{c.type}</Pill>
                  <Pill>{c.dailyBudget} / day</Pill>
                  <Pill>{c.bidStrategy}</Pill>
                </div>
                <p className="mt-2 text-sm text-muted">
                  {c.goal} · {c.locations.join(", ")} · {c.languages.join(", ")}
                </p>
                <div className="mt-4 space-y-4">
                  {c.adGroups.map((g, gi) => (
                    <details key={g.name} open={gi === 0} className="rounded-xl border border-line p-4">
                      <summary className="cursor-pointer font-medium">
                        {g.name} <span className="text-sm font-normal text-muted">· {g.theme}</span>
                      </summary>
                      <div className="mt-3 grid gap-5 text-sm md:grid-cols-2">
                        <div>
                          <h4 className="mb-1 font-semibold">Keywords</h4>
                          <ul className="space-y-0.5">
                            {g.keywords.map((k) => (
                              <li key={k.text + k.match} className="font-mono text-xs">
                                {k.match === "exact" ? `[${k.text}]` : k.match === "phrase" ? `"${k.text}"` : k.text}
                              </li>
                            ))}
                          </ul>
                          <p className="mt-2 text-xs text-muted">Final URL: {g.finalUrl}</p>
                        </div>
                        <div>
                          <h4 className="mb-1 font-semibold">Headlines</h4>
                          <ul className="space-y-0.5">{g.headlines.map((h) => <Copy key={h} text={h} max={30} />)}</ul>
                          <h4 className="mb-1 mt-3 font-semibold">Descriptions</h4>
                          <ul className="space-y-1">{g.descriptions.map((d) => <Copy key={d} text={d} max={90} />)}</ul>
                        </div>
                      </div>
                    </details>
                  ))}
                </div>
                <div className="mt-4 grid gap-5 text-sm md:grid-cols-3">
                  <div>
                    <h4 className="mb-1 font-semibold">Negative keywords</h4>
                    <p className="text-xs text-muted">{c.negativeKeywords.join(", ")}</p>
                  </div>
                  <div>
                    <h4 className="mb-1 font-semibold">Sitelinks</h4>
                    <ul className="space-y-1 text-xs">
                      {c.sitelinks.map((s) => (
                        <li key={s.text}>
                          <span className="font-medium">{s.text}</span> <span className="text-muted">· {s.description}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="mb-1 font-semibold">Callouts</h4>
                    <p className="text-xs text-muted">{c.callouts.join(" · ")}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </Section>
      )}

      {meta.campaigns.length > 0 && (
        <Section title="meta ads">
          <div className="space-y-6">
            {meta.campaigns.map((c) => (
              <Card key={c.name}>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="mr-2 text-lg font-semibold">{c.name}</h3>
                  <Pill>{c.objective}</Pill>
                  <Pill>{c.dailyBudget} / day</Pill>
                  <Pill>{c.conversionLocation}</Pill>
                </div>
                <h4 className="mb-2 mt-4 font-semibold">Audiences</h4>
                <div className="grid gap-3 md:grid-cols-2">
                  {c.adSets.map((a) => (
                    <div key={a.name} className="rounded-xl bg-black/[0.03] p-3 text-sm">
                      <div className="font-medium">{a.name}</div>
                      <div className="text-xs text-muted">
                        {a.audienceType} · {a.genders} · {a.ageMin}-{a.ageMax} · {a.locations.join(", ")}
                      </div>
                      {a.interests.length > 0 && <p className="mt-1 text-xs">Interests: {a.interests.join(", ")}</p>}
                      {a.exclusions.length > 0 && <p className="mt-1 text-xs text-muted">Exclude: {a.exclusions.join(", ")}</p>}
                      <p className="mt-1 text-xs text-muted">Placements: {a.placements}</p>
                    </div>
                  ))}
                </div>
                <h4 className="mb-2 mt-5 font-semibold">Ads</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  {c.ads.map((ad) => (
                    <div key={ad.name} className="overflow-hidden rounded-xl border border-line text-sm">
                      <div className="flex items-center justify-between border-b border-line px-4 py-2">
                        <span className="font-medium">{ad.name}</span>
                        <Pill>{ad.format}</Pill>
                      </div>
                      <div className="space-y-2 p-4">
                        <p className="whitespace-pre-line">{ad.primaryText}</p>
                        <div className="rounded-lg bg-black/[0.04] p-3 text-xs text-muted">
                          <span className="font-semibold text-ink">Creative: </span>
                          {ad.creativeBrief}
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="font-semibold">{ad.headline}</div>
                            <div className="text-xs text-muted">{ad.description}</div>
                          </div>
                          <span className="shrink-0 rounded-md bg-ink px-3 py-1 text-xs font-semibold text-white">
                            {ad.callToAction}
                          </span>
                        </div>
                        {ad.headline.length > 40 && (
                          <p className="text-xs font-medium text-red-600">Headline is {ad.headline.length}/40 characters</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </Section>
      )}

      <Section title="tracking">
        <Card>
          <div className="flex flex-wrap items-center gap-2">
            <Pill>{tracking.readiness}</Pill>
            {tracking.conversions.map((c) => (
              <Pill key={c}>{c}</Pill>
            ))}
          </div>
          <ol className="mt-4 space-y-3 text-sm">
            {tracking.steps.map((s) => (
              <li key={s.title} className="flex gap-3">
                <span className="mt-0.5 shrink-0 rounded-md border border-line px-2 py-0.5 text-xs">{s.priority}</span>
                <span>
                  <span className="font-medium">{s.title}.</span> <span className="text-muted">{s.detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
      </Section>

      <Section title="targets">
        <div className="grid gap-4 md:grid-cols-3">
          {kpis.map((k) => (
            <Card key={k.metric}>
              <div className="text-sm text-muted">{k.metric}</div>
              <div className="mt-1 text-2xl font-bold">{k.target}</div>
              <p className="mt-2 text-xs text-muted">{k.rationale}</p>
            </Card>
          ))}
        </div>
      </Section>

      <Section title="before we launch">
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <h3 className="mb-2 font-semibold">Launch checklist</h3>
            <List items={bp.launchChecklist} />
          </Card>
          <Card>
            <h3 className="mb-2 font-semibold">Risks to watch</h3>
            <List items={bp.risks} />
          </Card>
        </div>
      </Section>
    </>
  );
}

async function BlueprintContent({ params, searchParams }: PageProps<"/b/[id]">) {
  const { id } = await params;
  const { key } = await searchParams;
  const [sub, rec] = await Promise.all([getSubmission(id), getBlueprint(id)]);
  if (!sub) notFound();
  const adminKey = process.env.ADMIN_KEY && key === process.env.ADMIN_KEY ? String(key) : null;
  const name = String(sub.data.businessName ?? "Your business");

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <p className="text-sm font-semibold uppercase tracking-widest text-muted">Campaign blueprint</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight md:text-5xl">{name}</h1>
      <p className="mt-2 text-muted">
        {String(sub.data.website ?? "")}
        {rec?.status === "ready" && ` · prepared ${new Date(rec.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`}
      </p>
      {adminKey && (
        <div className="mt-4">
          <RegenerateButton id={id} adminKey={adminKey} label={rec ? "Regenerate blueprint" : "Generate blueprint"} />
        </div>
      )}

      {(!rec || rec.status === "generating") && (
        <div className="mt-10 rounded-2xl border border-line bg-white p-10 text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-black/10 border-t-ink" />
          <h2 className="mt-6 text-xl font-semibold">Building your blueprint</h2>
          <p className="mx-auto mt-2 max-w-md text-muted">
            We&apos;re reading your website and designing your campaigns. This usually takes one to three minutes, and
            this page updates on its own.
          </p>
          <BlueprintPoller id={id} />
        </div>
      )}

      {rec?.status === "failed" && (
        <div className="mt-10 rounded-2xl border border-line bg-white p-10 text-center">
          <h2 className="text-xl font-semibold">Your blueprint is being reviewed by our team</h2>
          <p className="mx-auto mt-2 max-w-md text-muted">We&apos;ll email you as soon as it&apos;s ready.</p>
          {adminKey && <p className="mt-4 text-sm text-red-600">Error: {rec.error}</p>}
        </div>
      )}

      {rec?.status === "ready" && rec.blueprint && (
        <>
          {rec.scan && adminKey && (
            <p className="mt-4 text-xs text-muted">
              Website pages read: {rec.scan.pages.length ? rec.scan.pages.map((p) => p.url).join(", ") : `none (${rec.scan.error})`}
            </p>
          )}
          <BlueprintBody bp={rec.blueprint} />
          <div className="mt-14 rounded-3xl bg-ink px-8 py-10 text-white">
            <h2 className="text-2xl font-bold">Next: connect your ad accounts</h2>
            <p className="mt-2 text-white/70">
              Once you approve this blueprint, we build these campaigns in your Google and Meta accounts, paused, for a
              final review before any money is spent.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
