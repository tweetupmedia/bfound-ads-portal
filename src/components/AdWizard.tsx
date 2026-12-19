"use client";

import { useActionState, useState } from "react";
import type { ActionState } from "@/app/app/actions";
import { Waiting } from "./ActionForm";
import PhotoPicker from "./PhotoPicker";

type Platform = "google" | "meta";

export interface WizardProps {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  connected: Record<Platform, boolean>;
  currency: string;
  suggestedBudget: number;
  services: string[];
  locations: string[];
  website: string;
  customers: string;
  privacyUrl: string;
  settingsHref: string;
}

const inputCls =
  "w-full rounded-xl border border-line bg-white px-4 py-3 text-base text-ink outline-none focus:border-ink focus:ring-2 focus:ring-black/10";

const WHERE: { id: Platform; title: string; text: string }[] = [
  { id: "google", title: "Google", text: "Shows when people search for what you offer, like \u201cEOR services UAE\u201d. Good for people ready to buy." },
  { id: "meta", title: "Facebook and Instagram", text: "Shows in people\u2019s feeds, picked by Meta as likely customers. Good for reaching new people." },
];

function Chips({ items, onPick }: { items: string[]; onPick: (v: string) => void }) {
  if (!items.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {items.map((s) => (
        <button key={s} type="button" onClick={() => onPick(s)} className="rounded-full border border-line px-3 py-1 text-sm hover:border-ink">
          {s}
        </button>
      ))}
    </div>
  );
}

/** "Run an ad": four plain questions, one per screen, then Claude writes the ad. */
export default function AdWizard(p: WizardProps) {
  const [step, setStep] = useState(0);
  const [where, setWhere] = useState<Platform[]>(
    (["google", "meta"] as Platform[]).filter((x) => p.connected[x]).length ? (["google", "meta"] as Platform[]).filter((x) => p.connected[x]) : ["google"],
  );
  const [service, setService] = useState(p.services.length === 1 ? p.services[0] : "");
  const [url, setUrl] = useState(p.website);
  const [locations, setLocations] = useState(p.locations.length === 1 ? p.locations[0] : "");
  const [customers, setCustomers] = useState(p.customers);
  const [privacy, setPrivacy] = useState(p.privacyUrl);
  const [budget, setBudget] = useState(String(p.suggestedBudget));
  const [state, formAction, pending] = useActionState(p.action, undefined);

  const perDay = Number(budget) || 0;
  const total = perDay * where.length;
  const ok = [where.length > 0, service.trim().length > 1 && url.trim().length > 3, locations.trim().length > 1, perDay >= 1];
  const titles = ["Where should your ad show?", "What are you promoting?", "Where are your customers?", "How much per day?"];
  const last = titles.length - 1;
  const money = (n: number) => `${p.currency} ${n.toLocaleString("en", { maximumFractionDigits: 0 })}`;

  return (
    <form action={formAction}>
      {/* Progress */}
      <div className="flex items-center gap-2" aria-label={`Step ${step + 1} of ${titles.length}`}>
        {titles.map((_, i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-ink" : "bg-black/10"}`} />
        ))}
      </div>
      <div className="mt-3 text-sm text-muted">Step {step + 1} of {titles.length}</div>
      <h2 className="mt-1 text-3xl font-bold tracking-tight">{titles[step]}</h2>

      {/* Every field stays in the form; only the current step is shown. */}
      <div className={step === 0 ? "mt-6 space-y-3" : "hidden"}>
        <p className="text-muted">Pick one or both. You can change this later.</p>
        {WHERE.map((w) => {
          const on = where.includes(w.id);
          const live = p.connected[w.id];
          return (
            <label key={w.id} className={`flex cursor-pointer items-start gap-4 rounded-2xl border-2 p-5 ${on ? "border-ink" : "border-line hover:border-black/30"} ${live ? "" : "opacity-60"}`}>
              <input
                type="checkbox"
                name="platform"
                value={w.id}
                checked={on}
                disabled={!live}
                onChange={() => setWhere(on ? where.filter((x) => x !== w.id) : [...where, w.id])}
                className="mt-1 h-5 w-5 accent-black"
              />
              <span>
                <span className="block text-lg font-semibold">{w.title}</span>
                <span className="mt-0.5 block text-sm text-muted">{w.text}</span>
                {!live && (
                  <a href={p.settingsHref} className="mt-1 block text-sm font-medium text-ink underline">Not connected yet. Connect it first</a>
                )}
              </span>
            </label>
          );
        })}
      </div>

      <div className={step === 1 ? "mt-6 space-y-5" : "hidden"}>
        <label className="block">
          <span className="block font-medium">The service or product, in a few words</span>
          <input name="service" value={service} onChange={(e) => setService(e.target.value)} className={`${inputCls} mt-2`} placeholder="e.g. Employer of Record services" />
          <Chips items={p.services.filter((s) => s !== service)} onPick={setService} />
        </label>
        <label className="block">
          <span className="block font-medium">The web page people should land on</span>
          <span className="block text-sm text-muted">Best is the page about this service. Your home page works too.</span>
          <input name="url" value={url} onChange={(e) => setUrl(e.target.value)} className={`${inputCls} mt-2`} placeholder="https://yourwebsite.com/service" inputMode="url" />
        </label>
        {where.includes("meta") && (
          <div className="rounded-2xl border border-line p-5">
            <span className="block font-medium">A photo for Facebook and Instagram</span>
            <span className="block text-sm text-muted">Add one and your Facebook and Instagram ad is finished for you, contact form included. You can also add it on the next page.</span>
            <div className="mt-3"><PhotoPicker /></div>
            <label className="mt-4 block">
              <span className="block text-sm font-medium">Your privacy policy page</span>
              <span className="block text-xs text-muted">Meta shows this link on the contact form. Check it opens.</span>
              <input name="privacy" value={privacy} onChange={(e) => setPrivacy(e.target.value)} className={`${inputCls} mt-1 text-sm`} placeholder="https://yourwebsite.com/privacy-policy" inputMode="url" />
            </label>
          </div>
        )}
      </div>

      <div className={step === 2 ? "mt-6 space-y-5" : "hidden"}>
        <label className="block">
          <span className="block font-medium">Cities or countries</span>
          <span className="block text-sm text-muted">Only people in these places will see the ad. Separate places with commas.</span>
          <input name="locations" value={locations} onChange={(e) => setLocations(e.target.value)} className={`${inputCls} mt-2`} placeholder="e.g. Dubai, Abu Dhabi" />
          <Chips items={p.locations.filter((s) => s !== locations)} onPick={setLocations} />
        </label>
        <label className="block">
          <span className="block font-medium">Who are they? <span className="font-normal text-muted">(optional)</span></span>
          <input name="customers" value={customers} onChange={(e) => setCustomers(e.target.value)} className={`${inputCls} mt-2`} placeholder="e.g. HR managers at companies hiring abroad" />
        </label>
      </div>

      <div className={step === 3 ? "mt-6" : "hidden"}>
        <p className="text-muted">This is the most the ad can spend in a day{where.length > 1 ? ", on each platform" : ""}. Start small; you can raise it once leads come in.</p>
        <div className="mt-5 flex items-center gap-3">
          <span className="text-lg font-semibold">{p.currency}</span>
          <input name="budget" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" className={`${inputCls} max-w-40 text-2xl font-bold`} />
          <span className="text-muted">a day</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {[10, 20, 30, 50].map((n) => (
            <button key={n} type="button" onClick={() => setBudget(String(n))} className={`rounded-full border px-3 py-1 text-sm ${perDay === n ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}>
              {money(n)}{n === p.suggestedBudget ? " · suggested" : ""}
            </button>
          ))}
        </div>
        <div className="mt-6 rounded-2xl bg-black/[0.04] p-5">
          <div className="text-sm text-muted">At most</div>
          <div className="text-2xl font-bold">{money(total * 30)} a month</div>
          <div className="mt-1 text-sm text-muted">
            {money(perDay)} a day{where.length > 1 ? " × 2 platforms" : ""}. Nothing is spent until you switch the ad on yourself.
          </div>
        </div>
        <input type="hidden" name="currency" value={p.currency} />
      </div>

      {/* Buttons */}
      <div className="mt-8 flex flex-wrap items-center gap-3">
        {step > 0 && !pending && (
          <button type="button" onClick={() => setStep(step - 1)} className="rounded-full border border-line px-5 py-2.5 font-medium hover:border-ink">Back</button>
        )}
        {step < last ? (
          <button
            key="next"
            type="button"
            disabled={!ok[step]}
            onClick={(e) => {
              // The button turns into "Write my ad" on the last step: don't let this click submit the form.
              e.preventDefault();
              setStep(step + 1);
            }} className="rounded-full bg-ink px-6 py-2.5 font-semibold text-white hover:bg-black disabled:opacity-40">
            Next
          </button>
        ) : (
          <button key="submit" type="submit" disabled={!ok.every(Boolean) || pending} className="rounded-full bg-ink px-6 py-2.5 font-semibold text-white hover:bg-black disabled:opacity-40">
            {pending ? "Writing your ad…" : "Write my ad"}
          </button>
        )}
        {pending && <Waiting label="Writing your ad, about a minute" long />}
      </div>
      {!pending && state?.error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {step === last && !pending && <p className="mt-4 text-sm text-muted">Claude writes the ad for you. You&apos;ll see exactly how it looks before anything is created.</p>}
    </form>
  );
}
