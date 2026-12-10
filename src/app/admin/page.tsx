import type { Metadata } from "next";
import { Suspense } from "react";
import { STEPS, isVisible } from "@/lib/intake";
import { listSubmissions } from "@/lib/store";
import RegenerateButton from "@/components/RegenerateButton";

export const metadata: Metadata = { title: "Briefs | befound ads team", robots: { index: false } };

// Team view of submitted briefs. Gated by ADMIN_KEY: /admin?key=...
export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-6 py-12 text-muted">Loading briefs...</div>}>
      <Briefs searchParams={searchParams} />
    </Suspense>
  );
}

async function Briefs({ searchParams }: Pick<PageProps<"/admin">, "searchParams">) {
  const { key } = await searchParams;
  const adminKey = process.env.ADMIN_KEY;
  if (!adminKey || key !== adminKey) {
    return (
      <div className="mx-auto max-w-md px-6 py-24 text-center text-muted">
        <h1 className="text-xl font-semibold text-ink">Team access only</h1>
        <p className="mt-2">Open this page with the team link.</p>
      </div>
    );
  }

  const subs = await listSubmissions();
  return (
    <div className="mx-auto max-w-6xl px-6 py-12">
      <h1 className="text-2xl font-bold text-ink">Client briefs ({subs.length})</h1>
      {subs.length === 0 && <p className="mt-4 text-muted">No briefs yet.</p>}
      <div className="mt-6 space-y-4">
        {subs.map((s) => (
          <details key={s.id} className="rounded-xl border border-line bg-white p-5">
            <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-semibold text-ink">{String(s.data.businessName ?? "Untitled")}</span>
              <span className="text-sm text-muted">{String(s.data.industry ?? "")}</span>
              <span className="text-sm text-muted">{String(s.data.monthlyBudget ?? "")}</span>
              <span className="ml-auto rounded-full bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">
                {s.status.replace("_", " ")}
              </span>
              <span className="text-xs text-muted">{new Date(s.createdAt).toLocaleString()}</span>
            </summary>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <a
                href={`/b/${s.id}?key=${encodeURIComponent(adminKey)}`}
                className="rounded-full bg-ink px-4 py-1.5 text-sm font-medium text-white"
              >
                Open blueprint
              </a>
              <RegenerateButton id={s.id} adminKey={adminKey} />
            </div>
            <div className="mt-4 grid gap-6 md:grid-cols-2">
              {STEPS.map((step) => (
                <section key={step.id}>
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{step.title}</h2>
                  <dl className="mt-2 space-y-1 text-sm">
                    {step.fields
                      .filter((f) => isVisible(f, s.data) && s.data[f.id] && String(s.data[f.id]))
                      .map((f) => {
                        const v = s.data[f.id];
                        return (
                          <div key={f.id}>
                            <dt className="inline text-muted">{f.label}: </dt>
                            <dd className="inline whitespace-pre-line text-ink">
                              {Array.isArray(v) ? v.join(", ") : v}
                            </dd>
                          </div>
                        );
                      })}
                  </dl>
                </section>
              ))}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
