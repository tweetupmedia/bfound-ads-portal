import ActionForm from "@/components/ActionForm";
import CopyButton from "@/components/CopyButton";
import { applyGoogleChangesAction, implementAction, implementationStatusAction } from "@/app/app/implement-actions";
import { hasGoogleChanges, type GoogleChanges, type ImplRow, type ImplSource } from "@/lib/implement";

/** The exact Google Ads changes a pack would make, shown before the teammate confirms them. */
function GoogleChangesPreview({ g }: { g: GoogleChanges }) {
  const lines: string[] = [];
  for (const n of g.negativeKeywords)
    if (n.keywords.length) lines.push(`Add ${n.keywords.length} negative keyword${n.keywords.length === 1 ? "" : "s"} (${n.matchType.toLowerCase()} match) to ${n.campaign === "ALL" ? "every Search campaign" : `"${n.campaign}"`}: ${n.keywords.join(", ")}`);
  for (const p of g.pauseCampaigns) lines.push(`Pause "${p}"`);
  for (const b of g.dailyBudgets) lines.push(`Set the daily budget of "${b.campaign}" to ${b.amount}`);
  return <ul className="mt-2 list-disc space-y-1 pl-5">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>;
}

/** The "Implement" step under one suggestion: a button, or the finished pack once implemented. */
export default function ImplementBlock({
  wsId,
  source,
  sourceId,
  index,
  impl,
  children,
}: {
  wsId: string;
  source: ImplSource;
  sourceId: string;
  index: number;
  impl?: ImplRow;
  children?: React.ReactNode;
}) {
  if (!impl || impl.status === "prepared")
    return (
      <div className="mt-2 flex flex-wrap items-start gap-3">
        <ActionForm
          inline
          action={implementAction.bind(null, wsId, source, sourceId, index)}
          submitLabel={impl ? "Implement · ready now" : "Implement"}
          pendingLabel={impl ? "Opening…" : "Working on it… (under a minute)"}
        />
        {children}
        {impl && <p className="w-full text-xs text-muted">Already prepared: {impl.data.summary}</p>}
      </div>
    );
  const d = impl.data;
  const done = impl.status === "done";
  const google = hasGoogleChanges(d.googleChanges) ? d.googleChanges : null;
  return (
    <details className="mt-2 rounded-xl border border-line bg-black/[0.02] p-3" open={!done}>
      <summary className="cursor-pointer text-sm font-semibold">
        {done ? "✓ Implemented" : "Ready to put live"} <span className="font-normal text-muted">· {d.summary}</span>
      </summary>
      <div className="mt-3 space-y-3 text-sm">
        {impl.applied ? (
          <div className="rounded-lg border border-green-200 bg-green-50 p-3">
            <div className="text-xs font-semibold uppercase text-green-800">Applied in Google Ads</div>
            <ul className="mt-1 list-disc space-y-1 pl-5">{impl.applied.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
          </div>
        ) : (
          google &&
          !done && (
            <div className="rounded-lg border-2 border-ink bg-white p-3">
              <div className="text-xs font-semibold uppercase">One tap: apply in Google Ads</div>
              <GoogleChangesPreview g={google} />
              <ActionForm action={applyGoogleChangesAction.bind(null, wsId, impl.id)} submitLabel="Apply in Google Ads" pendingLabel="Applying…" className="mt-3">
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" name="confirm" className="mt-1" /> I&apos;ve checked these changes. Apply them now (all or nothing).
                </label>
              </ActionForm>
            </div>
          )
        )}
        {d.deliverables.map((x, i) => (
          <div key={i} className="rounded-lg border border-line bg-white p-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase text-muted">{x.label}</span>
              <CopyButton text={x.content} />
            </div>
            <p className="mt-1 whitespace-pre-line">{x.content}</p>
          </div>
        ))}
        {d.steps.length > 0 && (
          <div>
            <div className="text-xs font-semibold uppercase text-muted">{google && !impl.applied ? "Or do it by hand" : "Steps"}</div>
            <ol className="mt-1 list-decimal space-y-1 pl-5">{d.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </div>
        )}
        {d.manualBecause && <p className="text-xs text-muted">Done by hand because: {d.manualBecause}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <ActionForm inline action={implementationStatusAction.bind(null, wsId, impl.id, done ? "ready" : "done")} submitLabel={done ? "Mark not done" : "Mark as done"} pendingLabel="Saving…" />
          {!done && <ActionForm action={implementAction.bind(null, wsId, source, sourceId, index)} submitLabel="Redo" pendingLabel="Redoing…" inline />}
          {children}
        </div>
      </div>
    </details>
  );
}
