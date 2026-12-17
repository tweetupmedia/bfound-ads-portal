import ActionForm from "@/components/ActionForm";
import CopyButton from "@/components/CopyButton";
import { implementAction, implementationStatusAction } from "@/app/app/implement-actions";
import type { ImplRow, ImplSource } from "@/lib/implement";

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
  if (!impl)
    return (
      <div className="mt-2 flex flex-wrap items-start gap-3">
        <ActionForm inline action={implementAction.bind(null, wsId, source, sourceId, index)} submitLabel="Implement" pendingLabel="Working on it… (under a minute)" />
        {children}
      </div>
    );
  const d = impl.data;
  const done = impl.status === "done";
  return (
    <details className="mt-2 rounded-xl border border-line bg-black/[0.02] p-3" open={!done}>
      <summary className="cursor-pointer text-sm font-semibold">
        {done ? "✓ Implemented" : "Ready to put live"} <span className="font-normal text-muted">· {d.summary}</span>
      </summary>
      <div className="mt-3 space-y-3 text-sm">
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
            <div className="text-xs font-semibold uppercase text-muted">Steps</div>
            <ol className="mt-1 list-decimal space-y-1 pl-5">{d.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </div>
        )}
        {d.manualBecause && <p className="text-xs text-muted">Done by hand because: {d.manualBecause}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <form action={implementationStatusAction.bind(null, wsId, impl.id, done ? "ready" : "done")}>
            <button className="rounded-full bg-ink px-5 py-2 text-sm font-semibold text-white">{done ? "Mark not done" : "Mark as done"}</button>
          </form>
          {!done && <ActionForm action={implementAction.bind(null, wsId, source, sourceId, index)} submitLabel="Redo" pendingLabel="Redoing…" inline />}
          {children}
        </div>
      </div>
    </details>
  );
}
