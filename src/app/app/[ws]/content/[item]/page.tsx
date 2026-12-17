import Link from "next/link";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/crm";
import { getContent } from "@/lib/content";
import { KINDS, type AdCreatives, type Calendar, type ProfileAudit } from "@/lib/content-schema";
import { setContentStatusAction } from "../../../actions";
import CopyButton from "@/components/CopyButton";
import { Card, ScoreBadge, fmtDate } from "@/components/ui";
import { AUDIT_FIX_POINTS, movedScore } from "@/lib/score";
import ImplementBlock from "@/components/ImplementBlock";
import StepFlow, { type FlowStep } from "@/components/StepFlow";
import { listImplementations, type ImplRow } from "@/lib/implement";

export const maxDuration = 300;

function Count({ text, max }: { text: string; max: number }) {
  return <span className={`font-mono text-xs ${text.length > max ? "font-semibold text-red-600" : "text-muted"}`}>{text.length}/{max}</span>;
}

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 mt-10 text-2xl font-bold lowercase tracking-tight">{children}</h2>;
}

function AuditView({ d, wsId, itemId, impls }: { d: ProfileAudit; wsId: string; itemId: string; impls: Map<number, ImplRow> }) {
  const steps: FlowStep[] = [];
  const doneFixes = d.fixesBeforeAds.filter((_, i) => impls.get(i)?.status === "done").length;
  const score = movedScore(d.overallScore, Array(doneFixes).fill(AUDIT_FIX_POINTS));
  steps.push({
    title: "your score",
    body: (
      <div className="space-y-4">
        <Card className="flex flex-wrap items-center gap-6">
          <ScoreBadge base={score.base} now={score.now} />
          <p className="flex-1 text-lg">{d.verdict}</p>
        </Card>
        <div className="grid gap-3 md:grid-cols-2">
          {d.scores.map((s) => (
            <Card key={s.area}>
              <div className="flex justify-between text-sm"><span className="font-semibold">{s.area}</span><span>{s.score}/10</span></div>
              <div className="mt-2 h-1.5 rounded-full bg-black/10"><div className="h-1.5 rounded-full bg-ink" style={{ width: `${s.score * 10}%` }} /></div>
              <p className="mt-2 text-sm text-muted">{s.finding}</p>
            </Card>
          ))}
        </div>
        <p className="text-sm text-muted">Next: {d.fixesBeforeAds.length} fixes, one at a time. Click Implement on the ones you approve.</p>
      </div>
    ),
  });
  d.fixesBeforeAds.forEach((f, i) => {
    const impl = impls.get(i);
    steps.push({
      title: f.fix,
      tag: `${f.effort} fix`,
      done: impl?.status === "done",
      body: (
        <Card>
          <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-xs">{f.effort}</span>
          <p className="mt-3">{f.why}</p>
          <div className="mt-4 border-t border-line pt-3">
            <ImplementBlock wsId={wsId} source="audit" sourceId={itemId} index={i} impl={impl} />
          </div>
        </Card>
      ),
    });
  });
  steps.push({
    title: "your new bio",
    body: (
      <div className="space-y-3">
        <Card className="flex items-start justify-between gap-4">
          <p className="whitespace-pre-line text-lg">{d.rewrittenBio}</p>
          <span className="flex shrink-0 items-center gap-2"><Count text={d.rewrittenBio} max={150} /><CopyButton text={d.rewrittenBio} /></span>
        </Card>
        <Card>
          <h3 className="font-semibold">Story highlights</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {d.highlights.map((h) => <span key={h} className="rounded-full border border-line px-3 py-1 text-sm">{h}</span>)}
          </div>
        </Card>
        <p className="text-xs text-muted">Instagram doesn&apos;t let apps edit your profile, so copy the bio and paste it in Edit profile.</p>
      </div>
    ),
  });
  steps.push({
    title: "what to post about",
    body: (
      <div className="grid gap-3 md:grid-cols-2">
        {d.contentPillars.map((p) => (
          <Card key={p.name}>
            <h3 className="font-semibold">{p.name}</h3>
            <p className="mt-1 text-sm text-muted">{p.why}</p>
            <ul className="mt-2 list-disc pl-5 text-sm">{p.examples.map((e) => <li key={e}>{e}</li>)}</ul>
          </Card>
        ))}
      </div>
    ),
  });
  steps.push({
    title: "your first 9 posts",
    body: (
      <>
        <div className="grid max-w-xl grid-cols-3 gap-2">
          {d.first9Posts.map((p, i) => (
            <div key={i} className="aspect-square overflow-auto rounded-xl border border-line bg-white p-3 text-xs">
              <div className="font-semibold">{i + 1}. {p.format}</div>
              <p className="mt-1 text-muted">{p.idea}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">Want these written out? Use Content calendar in the content studio.</p>
      </>
    ),
  });
  return <StepFlow id={`audit:${itemId}`} steps={steps} summaryHref={`/app/${wsId}/summary`} />;
}

function CreativesView({ d }: { d: AdCreatives }) {
  return (
    <>
      <p className="mt-6 text-muted">{d.strategyNote}</p>
      {d.meta.length > 0 && (
        <>
          <H>meta ads.</H>
          <div className="grid gap-4 md:grid-cols-2">
            {d.meta.map((a, i) => (
              <Card key={i}>
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{a.angle}</span>
                  <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-xs">{a.format}</span>
                </div>
                <div className="mt-3 flex items-start justify-between gap-3">
                  <p className="whitespace-pre-line text-sm">{a.primaryText}</p>
                  <CopyButton text={a.primaryText} />
                </div>
                <div className="mt-3 rounded-lg bg-black/[0.03] p-3 text-sm">
                  <div className="flex justify-between gap-2"><b>{a.headline}</b><Count text={a.headline} max={40} /></div>
                  <div className="flex justify-between gap-2 text-muted"><span>{a.description}</span><Count text={a.description} max={30} /></div>
                  <div className="mt-2 inline-block rounded-md bg-ink px-3 py-1 text-xs font-semibold text-white">{a.callToAction}</div>
                </div>
                <p className="mt-3 text-xs"><b>Visual: </b><span className="text-muted">{a.visualBrief}</span></p>
                <details className="mt-2 text-xs">
                  <summary className="cursor-pointer font-medium">Image prompt</summary>
                  <div className="mt-1 flex items-start justify-between gap-2"><p className="text-muted">{a.imagePrompt}</p><CopyButton text={a.imagePrompt} /></div>
                </details>
                {a.videoScript && (
                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer font-medium">Video script</summary>
                    <p className="mt-1 whitespace-pre-line text-muted">{a.videoScript}</p>
                  </details>
                )}
              </Card>
            ))}
          </div>
        </>
      )}
      {d.google.headlines.length > 0 && (
        <>
          <H>google ads.</H>
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <div className="mb-2 flex justify-between"><h3 className="font-semibold">Headlines</h3><CopyButton text={d.google.headlines.join("\n")} label="Copy all" /></div>
              <ul className="space-y-1 text-sm">{d.google.headlines.map((h) => <li key={h} className="flex justify-between gap-2"><span>{h}</span><Count text={h} max={30} /></li>)}</ul>
            </Card>
            <Card>
              <div className="mb-2 flex justify-between"><h3 className="font-semibold">Long headlines</h3><CopyButton text={d.google.longHeadlines.join("\n")} label="Copy all" /></div>
              <ul className="space-y-2 text-sm">{d.google.longHeadlines.map((h) => <li key={h} className="flex justify-between gap-2"><span>{h}</span><Count text={h} max={90} /></li>)}</ul>
            </Card>
            <Card>
              <div className="mb-2 flex justify-between"><h3 className="font-semibold">Descriptions</h3><CopyButton text={d.google.descriptions.join("\n")} label="Copy all" /></div>
              <ul className="space-y-2 text-sm">{d.google.descriptions.map((h) => <li key={h} className="flex justify-between gap-2"><span>{h}</span><Count text={h} max={90} /></li>)}</ul>
            </Card>
          </div>
          <Card className="mt-4">
            <h3 className="mb-2 font-semibold">Image briefs</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm">{d.google.imageBriefs.map((b) => <li key={b}>{b}</li>)}</ul>
          </Card>
        </>
      )}
      <H>before publishing.</H>
      <Card><ul className="list-disc space-y-1 pl-5 text-sm">{d.checklist.map((c) => <li key={c}>{c}</li>)}</ul></Card>
    </>
  );
}

function CalendarView({ d }: { d: Calendar }) {
  const weeks = [...new Set(d.posts.map((p) => p.week))].sort((a, b) => a - b);
  return (
    <>
      <p className="mt-6 text-muted">{d.approach}</p>
      <p className="mt-2 text-sm">Pillars: {d.pillars.join(" · ")}</p>
      {weeks.map((w) => (
        <div key={w}>
          <H>week {w}.</H>
          <div className="grid gap-4 md:grid-cols-2">
            {d.posts.filter((p) => p.week === w).map((p, i) => {
              const full = `${p.caption}\n\n${p.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")}`;
              return (
                <Card key={i}>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <b className="text-sm">{p.day}</b>
                    <span className="rounded-full bg-black/5 px-2 py-0.5">{p.format}</span>
                    <span className="rounded-full bg-black/5 px-2 py-0.5">{p.platform}</span>
                    <span className="text-muted">{p.pillar}</span>
                  </div>
                  <p className="mt-3 font-semibold">{p.hook}</p>
                  <div className="mt-2 flex items-start justify-between gap-3">
                    <p className="whitespace-pre-line text-sm text-muted">{full}</p>
                    <CopyButton text={full} />
                  </div>
                  <p className="mt-3 text-xs"><b>Visual: </b><span className="text-muted">{p.visualBrief}</span></p>
                  {p.adTieIn && <p className="mt-1 text-xs"><b>Ads: </b><span className="text-muted">{p.adTieIn}</span></p>}
                </Card>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}

export default async function ContentItemPage({ params }: PageProps<"/app/[ws]/content/[item]">) {
  const { ws: wsId, item: itemId } = await params;
  const { ws } = await requireWorkspace(wsId);
  const item = await getContent(ws.id, itemId);
  if (!item) notFound();
  const approved = item.status === "approved";
  const impls = item.kind === "audit" ? await listImplementations(ws.id, "audit", item.id) : new Map<number, ImplRow>();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <Link href={`/app/${ws.id}/content`} className="text-sm text-muted hover:text-ink">← Content studio</Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold tracking-tight">{item.title}</h1>
        <span className={`rounded-full px-2.5 py-0.5 text-xs ${approved ? "bg-green-100 text-green-800" : "bg-black/5"}`}>{item.status}</span>
      </div>
      <p className="mt-1 text-sm text-muted">{KINDS[item.kind].label} · created {fmtDate(item.created_at)}</p>
      <div className="mt-4 flex gap-2">
        <form action={setContentStatusAction.bind(null, ws.id, item.id, approved ? "draft" : "approved")}>
          <button className="rounded-full bg-ink px-4 py-1.5 text-sm font-medium text-white">{approved ? "Move back to draft" : "Approve"}</button>
        </form>
        <form action={setContentStatusAction.bind(null, ws.id, item.id, "archived")}>
          <button className="rounded-full border border-line px-4 py-1.5 text-sm">Archive</button>
        </form>
      </div>
      {item.kind === "audit" && <AuditView d={item.data as ProfileAudit} wsId={ws.id} itemId={item.id} impls={impls} />}
      {item.kind === "creatives" && <CreativesView d={item.data as AdCreatives} />}
      {item.kind === "calendar" && <CalendarView d={item.data as Calendar} />}
    </div>
  );
}
