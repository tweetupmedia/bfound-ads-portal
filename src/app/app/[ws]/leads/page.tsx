import Link from "next/link";
import { STAGES, SOURCES, leadStats, listLeads, replyStats, requireWorkspace, sourceLabel, stageLabel, minsLabel } from "@/lib/crm";
import { companyName } from "@/lib/company";
import { addLeadAction, setStageAction } from "../../actions";
import ActionForm from "@/components/ActionForm";
import StageSelect from "@/components/StageSelect";
import { Card, EmptyState, Field, StagePill, WaitBadge, fmtDate, inputCls } from "@/components/ui";
import ContactButtons from "@/components/ContactButtons";

export default async function LeadsPage({ params, searchParams }: PageProps<"/app/[ws]/leads">) {
  const { ws: wsId } = await params;
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const view = one(sp.view) === "list" ? "list" : "board";
  const filters = { stage: one(sp.stage), source: one(sp.source), q: one(sp.q) };
  const { ws } = await requireWorkspace(wsId);
  const [leads, stats, reply] = await Promise.all([listLeads(ws.id, filters), leadStats(ws.id), replyStats(ws.id)]);
  const waText = (name: string) => {
    const first = name.split(" ")[0];
    return `${first && !/lead/i.test(first) ? `Hi ${first}` : "Hi"}, thanks for getting in touch with ${companyName()}. When is a good time for a quick call about what you need?`;
  };
  const base = `/app/${ws.id}/leads`;
  const qs = (v: string) => {
    const p = new URLSearchParams({ ...Object.fromEntries(Object.entries(filters).filter(([, x]) => x)), view: v });
    return `${base}?${p}`;
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-4xl font-bold lowercase tracking-tight">leads.</h1>
        <div className="hidden gap-2 text-sm md:flex">
          <Link href={qs("board")} className={`rounded-full px-4 py-1.5 ${view === "board" ? "bg-ink text-white" : "border border-line"}`}>Board</Link>
          <Link href={qs("list")} className={`rounded-full px-4 py-1.5 ${view === "list" ? "bg-ink text-white" : "border border-line"}`}>List</Link>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <Card><div className="text-sm text-muted">Total leads</div><div className="text-3xl font-bold">{stats.total}</div></Card>
        <Card>
          <div className="text-sm text-muted">Reply speed (7 days)</div>
          <div className="text-3xl font-bold">{reply.medianMins == null ? "–" : minsLabel(reply.medianMins)}</div>
          <div className="text-xs text-muted">{reply.waiting ? `${reply.waiting} waiting now` : "nobody waiting"} · {stats.last30} leads in 30 days</div>
        </Card>
        <Card>
          <div className="text-sm text-muted">Won</div>
          <div className="text-3xl font-bold">{stats.wonCount}</div>
          <div className="text-xs text-muted">{stats.winRate == null ? "No closed leads yet" : `${stats.winRate}% win rate`}{stats.wonValue ? ` · ${stats.wonValue.toLocaleString()} value` : ""}</div>
        </Card>
        <Card>
          <div className="text-sm text-muted">Top sources</div>
          <ul className="mt-1 space-y-0.5 text-xs">
            {stats.bySource.slice(0, 3).map(([s, n]) => (
              <li key={s} className="flex justify-between"><span>{sourceLabel(s)}</span><b>{n}</b></li>
            ))}
            {stats.bySource.length === 0 && <li className="text-muted">None yet</li>}
          </ul>
        </Card>
      </div>

      <form className="mt-6 flex flex-wrap gap-2" action={base}>
        <input type="hidden" name="view" value={view} />
        <input name="q" defaultValue={filters.q} placeholder="Search name, email, phone, campaign" className="w-full rounded-lg sm:w-72 border border-line bg-white px-3 py-2 text-sm outline-none focus:border-ink" />
        <select name="stage" defaultValue={filters.stage} className="rounded-lg border border-line bg-white px-3 py-2 text-sm">
          <option value="">All stages</option>
          {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <select name="source" defaultValue={filters.source} className="rounded-lg border border-line bg-white px-3 py-2 text-sm">
          <option value="">All sources</option>
          {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <button className="rounded-full border border-ink px-4 text-sm">Filter</button>
        {(filters.q || filters.stage || filters.source) && <Link href={`${base}?view=${view}`} className="self-center text-sm text-muted underline">Clear</Link>}
      </form>

      <details className="mt-4 rounded-2xl border border-line bg-white p-5">
        <summary className="cursor-pointer font-semibold">+ Add a lead</summary>
        <ActionForm action={addLeadAction.bind(null, ws.id)} submitLabel="Add lead" className="mt-4">
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Name"><input name="name" className={inputCls} /></Field>
            <Field label="Email"><input name="email" type="email" className={inputCls} /></Field>
            <Field label="Phone"><input name="phone" className={inputCls} /></Field>
            <Field label="Source">
              <select name="source" defaultValue="manual" className={inputCls}>
                {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </Field>
            <Field label="Campaign"><input name="campaign" className={inputCls} /></Field>
            <Field label="Deal value"><input name="value" inputMode="decimal" className={inputCls} /></Field>
          </div>
          <div className="mt-3"><Field label="Message or notes"><textarea name="message" rows={2} className={inputCls} /></Field></div>
        </ActionForm>
      </details>

      {leads.length === 0 ? (
        <div className="mt-6">
          {filters.q || filters.stage || filters.source ? (
            <EmptyState title="no matches." text="No leads match these filters." href={`${base}?view=${view}`} cta="Clear filters" />
          ) : (
            <EmptyState title="no leads yet." text="Leads from Meta and Google lead forms arrive here by themselves. You can also add one above, or connect your website form." href={`/app/${ws.id}/settings`} cta="Connect your website form" />
          )}
        </div>
      ) : (
        <>
        <ul className="mt-6 space-y-2 md:hidden">
          {leads.map((l) => (
            <li key={l.id} className="rounded-2xl border border-line bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <Link href={`${base}/${l.id}`} className="min-w-0">
                  <div className="font-medium">{l.name}</div>
                  <div className="truncate text-xs text-muted">{sourceLabel(l.source)}{l.campaign ? ` · ${l.campaign}` : ""} · {fmtDate(l.created_at)}</div>
                </Link>
                <span className="flex flex-col items-end gap-1">
                  <StagePill stage={l.stage} label={stageLabel(l.stage)} />
                  {l.stage === "new" && <WaitBadge since={l.created_at} small />}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <ContactButtons phone={l.phone} email={l.email} waText={waText(l.name)} />
                <span className="ml-auto"><StageSelect action={setStageAction.bind(null, ws.id, l.id)} stage={l.stage} stages={STAGES} /></span>
              </div>
            </li>
          ))}
        </ul>
        <div className="hidden md:block">
        {view === "board" ? (
        <div className="mt-6 flex gap-3 overflow-x-auto pb-4">
          {STAGES.map((s) => {
            const col = leads.filter((l) => l.stage === s.id);
            return (
              <div key={s.id} className="min-w-44 flex-1 rounded-2xl bg-black/[0.03] p-2">
                <div className="flex items-center justify-between px-2 py-1 text-sm font-semibold">
                  {s.label} <span className="text-muted">{col.length}</span>
                </div>
                <div className="space-y-2">
                  {col.map((l) => (
                    <div key={l.id} className="rounded-xl border border-line bg-white p-3">
                      <Link href={`${base}/${l.id}`} className="font-medium hover:underline">{l.name}</Link>
                      <div className="truncate text-xs text-muted">{sourceLabel(l.source)}{l.campaign ? ` · ${l.campaign}` : ""}</div>
                      {l.stage === "new" && <div className="mt-1"><WaitBadge since={l.created_at} small /></div>}
                      <div className="mt-2"><ContactButtons phone={l.phone} email={l.email} small waText={waText(l.name)} /></div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <StageSelect action={setStageAction.bind(null, ws.id, l.id)} stage={l.stage} stages={STAGES} />
                        <span className="text-[11px] text-muted">{fmtDate(l.created_at)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs uppercase text-muted">
              <tr><th className="p-3">Lead</th><th className="p-3">Contact</th><th className="p-3">Source</th><th className="p-3">Campaign</th><th className="p-3">Stage</th><th className="p-3">Received</th></tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id} className="border-b border-line last:border-0">
                  <td className="p-3"><Link href={`${base}/${l.id}`} className="font-medium hover:underline">{l.name}</Link></td>
                  <td className="p-3 text-muted">{[l.email, l.phone].filter(Boolean).join(" · ")}</td>
                  <td className="p-3">{sourceLabel(l.source)}</td>
                  <td className="p-3 text-muted">{l.campaign ?? ""}</td>
                  <td className="p-3"><span className="flex flex-wrap items-center gap-1"><StagePill stage={l.stage} label={stageLabel(l.stage)} />{l.stage === "new" && <WaitBadge since={l.created_at} small />}</span></td>
                  <td className="p-3 text-muted">{fmtDate(l.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        </div>
        </>
      )}
    </div>
  );
}
