"use client";

import { useEffect, useState } from "react";
import { STEPS, isVisible, validateStep, type Field, type IntakeData } from "@/lib/intake";

const DRAFT_KEY = "bfound-intake-draft";
const REVIEW = STEPS.length; // index of the review screen

const inputCls =
  "w-full rounded-lg border border-line bg-white px-3 py-2.5 text-ink outline-none focus:border-brand focus:ring-2 focus:ring-black/10";

function FieldInput({
  field,
  value,
  error,
  onChange,
}: {
  field: Field;
  value: string | string[] | undefined;
  error?: string;
  onChange: (v: string | string[]) => void;
}) {
  const id = `f-${field.id}`;
  const str = typeof value === "string" ? value : "";
  const arr = Array.isArray(value) ? value : [];

  let control: React.ReactNode;
  if (field.type === "textarea") {
    control = (
      <textarea
        id={id}
        rows={3}
        className={inputCls}
        placeholder={field.placeholder}
        value={str}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  } else if (field.type === "select") {
    control = (
      <select id={id} className={inputCls} value={str} onChange={(e) => onChange(e.target.value)}>
        <option value="">Select...</option>
        {field.options?.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  } else if (field.type === "multiselect") {
    control = (
      <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`${id}-label`}>
        {field.options?.map((o) => {
          const on = arr.includes(o);
          return (
            <button
              type="button"
              key={o}
              aria-pressed={on}
              onClick={() => onChange(on ? arr.filter((x) => x !== o) : [...arr, o])}
              className={`rounded-full border px-3 py-1.5 text-sm transition ${
                on ? "border-brand bg-brand text-white" : "border-line bg-white text-ink hover:border-brand"
              }`}
            >
              {o}
            </button>
          );
        })}
      </div>
    );
  } else {
    control = (
      <input
        id={id}
        type={field.type === "url" ? "text" : field.type}
        inputMode={field.type === "url" ? "url" : undefined}
        className={inputCls}
        placeholder={field.placeholder}
        value={str}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  return (
    <div>
      <label id={`${id}-label`} htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {field.label}
        {field.required && <span className="text-brand"> *</span>}
      </label>
      {control}
      {field.help && !error && <p className="mt-1 text-xs text-muted">{field.help}</p>}
      {error && <p className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

function display(v: string | string[] | undefined) {
  if (Array.isArray(v)) return v.join(", ");
  return v ?? "";
}

export default function IntakeWizard() {
  const [step, setStep] = useState(0);
  const [data, setData] = useState<IntakeData>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [doneId, setDoneId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  // Restore an unfinished brief so clients can come back later.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
      if (raw) setData(JSON.parse(raw));
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded && !doneId) localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
  }, [data, loaded, doneId]);

  const set = (id: string, v: string | string[]) => {
    setData((d) => ({ ...d, [id]: v }));
    if (errors[id]) setErrors((e) => { const rest = { ...e }; delete rest[id]; return rest; });
  };

  const go = (n: number) => {
    setStep(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const next = () => {
    const e = validateStep(STEPS[step], data);
    setErrors(e);
    if (Object.keys(e).length === 0) go(step + 1);
  };

  const submit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const r = await fetch("/api/intake", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      const body = await r.json();
      if (!r.ok) {
        if (body.fields) {
          const first = STEPS.findIndex((s) => s.fields.some((f) => body.fields[f.id]));
          setErrors(body.fields);
          if (first >= 0) go(first);
        }
        throw new Error(body.error ?? "Something went wrong");
      }
      localStorage.removeItem(DRAFT_KEY);
      setDoneId(body.id);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  if (doneId) {
    return (
      <div className="rounded-2xl border border-line bg-white p-10 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-2xl text-green-700">
          ✓
        </div>
        <h1 className="mt-6 text-2xl font-bold text-ink">Brief received</h1>
        <p className="mx-auto mt-3 max-w-md text-muted">
          Thanks{data.contactName ? `, ${String(data.contactName).split(" ")[0]}` : ""}. We&apos;re scanning{" "}
          {display(data.website) || "your website"} and building your campaign blueprint. It takes a few minutes, and we&apos;ll also email{" "}
          {display(data.contactEmail)} when it&apos;s ready.
        </p>
        <a
          href={`/b/${doneId}`}
          className="mt-8 inline-block rounded-full bg-ink px-7 py-3 font-semibold text-white hover:bg-black"
        >
          Watch your blueprint being built
        </a>
        <p className="mt-6 font-mono text-xs text-muted">Reference: {doneId.slice(0, 8).toUpperCase()}</p>
      </div>
    );
  }

  const progress = Math.round((step / STEPS.length) * 100);

  return (
    <div>
      <div className="mb-8">
        <div className="flex items-center justify-between text-sm text-muted">
          <span>
            {step < REVIEW ? `Step ${step + 1} of ${STEPS.length}` : "Review"}
          </span>
          <span>{progress}%</span>
        </div>
        <div className="mt-2 h-2 rounded-full bg-line">
          <div className="h-2 rounded-full bg-brand transition-all" style={{ width: `${progress}%` }} />
        </div>
        <ol className="mt-4 hidden gap-2 text-xs md:flex">
          {[...STEPS.map((s) => s.title), "Review"].map((t, i) => (
            <li
              key={t}
              className={`flex-1 rounded-md px-2 py-1 text-center ${
                i === step ? "bg-brand text-white" : i < step ? "bg-brand/10 text-brand" : "bg-white text-muted"
              }`}
            >
              {t}
            </li>
          ))}
        </ol>
      </div>

      <div className="rounded-2xl border border-line bg-white p-6 md:p-8">
        {step < REVIEW ? (
          <>
            <h1 className="text-2xl font-bold text-ink">{STEPS[step].title}</h1>
            <p className="mt-1 text-muted">{STEPS[step].intro}</p>
            <div className="mt-6 space-y-5">
              {STEPS[step].fields
                .filter((f) => isVisible(f, data))
                .map((f) => (
                  <FieldInput
                    key={f.id}
                    field={f}
                    value={data[f.id]}
                    error={errors[f.id]}
                    onChange={(v) => set(f.id, v)}
                  />
                ))}
            </div>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-ink">Review your brief</h1>
            <p className="mt-1 text-muted">Check everything looks right, then send it to the befound team.</p>
            <div className="mt-6 space-y-6">
              {STEPS.map((s, i) => (
                <section key={s.id} className="rounded-xl border border-line p-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-ink">{s.title}</h2>
                    <button type="button" onClick={() => go(i)} className="text-sm font-medium text-brand">
                      Edit
                    </button>
                  </div>
                  <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm md:grid-cols-2">
                    {s.fields
                      .filter((f) => isVisible(f, data) && display(data[f.id]))
                      .map((f) => (
                        <div key={f.id}>
                          <dt className="text-muted">{f.label}</dt>
                          <dd className="whitespace-pre-line break-words text-ink">{display(data[f.id])}</dd>
                        </div>
                      ))}
                  </dl>
                </section>
              ))}
            </div>
            {submitError && <p className="mt-4 text-sm font-medium text-red-600">{submitError}</p>}
          </>
        )}

        <div className="mt-8 flex items-center justify-between border-t border-line pt-6">
          <button
            type="button"
            onClick={() => go(step - 1)}
            disabled={step === 0}
            className="rounded-lg px-4 py-2 font-medium text-muted hover:text-ink disabled:invisible"
          >
            Back
          </button>
          {step < REVIEW ? (
            <button
              type="button"
              onClick={next}
              className="rounded-full bg-brand px-7 py-2.5 font-semibold text-white hover:bg-brand-dark"
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={submitting}
              className="rounded-full bg-brand px-7 py-2.5 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
            >
              {submitting ? "Sending..." : "Submit brief"}
            </button>
          )}
        </div>
      </div>
      {step < REVIEW && (
        <p className="mt-4 text-center text-xs text-muted">Your answers are saved in this browser as you go.</p>
      )}
    </div>
  );
}
