import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireWorkspace } from "@/lib/crm";
import { getDraft } from "@/lib/drafts";
import { listConnections } from "@/lib/ads/connections";
import { buildGooglePlan, buildMetaPlan, parseMoney } from "@/lib/ads/plan";
import { guessPrivacyUrl, launchedPlatforms, type QuickDraft } from "@/lib/quick-ad";
import { publishQuickAdAction, setQuickPhotoAction } from "../../../quick-ad-actions";
import PhotoPicker from "@/components/PhotoPicker";
import ActionForm from "@/components/ActionForm";
import { Card, PageSkeleton } from "@/components/ui";

export const maxDuration = 120;

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};

/** Roughly how a Google search ad looks, using the first three headlines and two descriptions. */
function GooglePreview({ headlines, descriptions, url }: { headlines: string[]; descriptions: string[]; url: string }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4 font-[arial,sans-serif]">
      <div className="text-xs"><b>Sponsored</b></div>
      <div className="mt-1 flex items-center gap-2 text-sm">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/[0.06] text-[10px]">{host(url).slice(0, 1).toUpperCase()}</span>
        <span>
          <span className="block leading-tight">{host(url)}</span>
          <span className="block text-xs leading-tight text-muted">{url}</span>
        </span>
      </div>
      <div className="mt-2 text-lg leading-snug text-[#1a0dab]">{headlines.slice(0, 3).join(" | ")}</div>
      <div className="mt-1 text-sm text-[#4d5156]">{descriptions.slice(0, 2).join(" ")}</div>
    </div>
  );
}

/** Roughly how a Facebook or Instagram feed ad looks. The photo is added later in Meta. */
function MetaPreview({ page, photo, ad }: { page: string; photo?: string | null; ad: { primaryText: string; headline: string; description: string; callToAction: string; creativeBrief: string } }) {
  return (
    <div className="w-72 shrink-0 overflow-hidden rounded-xl border border-line bg-white text-sm">
      <div className="flex items-center gap-2 p-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-xs font-bold text-white">{page.slice(0, 1).toUpperCase()}</span>
        <span>
          <span className="block font-semibold leading-tight">{page}</span>
          <span className="block text-xs text-muted">Sponsored</span>
        </span>
      </div>
      <p className="line-clamp-4 px-3 pb-3">{ad.primaryText}</p>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- Meta-hosted image, shown as-is
        <img src={photo} alt="" className="aspect-square w-full object-cover" />
      ) : (
        <div className="flex aspect-square items-center justify-center bg-black/[0.05] p-5 text-center text-xs text-muted">
          <span><b className="block text-ink">Your photo goes here</b>{ad.creativeBrief}</span>
        </div>
      )}
      <div className="flex items-center justify-between gap-2 bg-black/[0.03] p-3">
        <span className="min-w-0">
          <span className="block truncate font-semibold">{ad.headline}</span>
          {ad.description && <span className="block truncate text-xs text-muted">{ad.description}</span>}
        </span>
        <span className="shrink-0 rounded-md bg-black/10 px-3 py-1.5 text-xs font-semibold">{ad.callToAction}</span>
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-2 text-sm">
      <span className="w-28 shrink-0 text-muted">{label}</span>
      <span className="min-w-0">{children}</span>
    </div>
  );
}

async function Review({ params, searchParams }: { params: PageProps<"/app/[ws]/new/[draft]">["params"]; searchParams: PageProps<"/app/[ws]/new/[draft]">["searchParams"] }) {
  const { ws: wsId, draft: draftId } = await params;
  const sp = await searchParams;
  const { ws } = await requireWorkspace(wsId);
  const [row, conns, launched] = await Promise.all([getDraft(ws.id, draftId), listConnections(ws.id), launchedPlatforms(ws.id, draftId)]);
  if (!row) notFound();
  const d = row.data as QuickDraft;
  const g = d.google.campaigns[0];
  const m = d.meta.campaigns[0];
  const gPlan = buildGooglePlan(d);
  const mPlan = buildMetaPlan(d);
  const gConn = conns.find((c) => c.platform === "google" && c.status === "active");
  const mConn = conns.find((c) => c.platform === "meta" && c.status === "active");
  const page = mConn?.page_name ?? ws.name;
  const platforms = [g && "google", m && "meta"].filter(Boolean) as ("google" | "meta")[];
  const allDone = platforms.length > 0 && platforms.every((p) => launched.has(p));
  const perDay = parseMoney(g?.dailyBudget ?? m?.dailyBudget ?? "") ?? 0;
  const cur = d.quick?.currency ?? (g?.dailyBudget ?? m?.dailyBudget ?? "").split(" ")[0];
  const keywords = g ? [...new Set(g.adGroups.flatMap((a) => a.keywords.map((k) => k.text)))] : [];
  const problems = [...gPlan.issues, ...mPlan.issues].filter((i) => i.level === "blocker");
  const base = `/app/${ws.id}`;
  const photo = d.quick?.photo;
  const metaFinished = !!(photo?.hash && d.quick?.privacyUrl);
  // Once the photo is in, Claude's "add a photo" reminders no longer apply.
  const tips = metaFinished ? d.beforeLaunch.filter((b) => !/photo|image|picture|creative/i.test(b)) : d.beforeLaunch;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      {allDone ? (
        <>
          <h1 className="text-4xl font-bold lowercase tracking-tight">your ad is created. 🎉</h1>
          <p className="mt-2 text-muted">It&apos;s switched off for now, so nothing is being spent. Here&apos;s how to switch it on when you&apos;re ready.</p>
          {sp.created && <p className="mt-4 rounded-xl bg-green-50 p-3 text-sm text-green-800">Done. Created in your {platforms.map((p) => (p === "google" ? "Google Ads" : "Meta")).join(" and ")} account, paused.</p>}
          {g && (
            <Card className="mt-6">
              <h2 className="text-lg font-semibold">Switch it on in Google</h2>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
                <li>Open <a className="underline" href="https://ads.google.com/aw/campaigns" target="_blank" rel="noreferrer">Google Ads</a> and pick the account <b>{gConn?.account_name ?? "you connected"}</b>.</li>
                <li>Find the campaign called <b>{g.name}</b>.</li>
                <li>Click the grey dot next to it and choose <b>Enable</b>.</li>
              </ol>
            </Card>
          )}
          {m && (
            <Card className="mt-4">
              <h2 className="text-lg font-semibold">{metaFinished ? "Switch it on in Facebook and Instagram" : "Finish and switch it on in Facebook and Instagram"}</h2>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
                <li>Open <a className="underline" href={`https://adsmanager.facebook.com/adsmanager/manage/campaigns${mConn?.account_id ? `?act=${mConn.account_id}` : ""}`} target="_blank" rel="noreferrer">Meta Ads Manager</a> and find <b>{m.name}</b>.</li>
                {metaFinished ? (
                  <li>Click into it and have a quick look at the {m.ads.length} ads and the contact form.</li>
                ) : (
                  <li>Inside it, click <b>Create ad</b>. Add a photo and copy in the ad text from below. Meta asks you to pick or make a simple contact form; the default one is fine.</li>
                )}
                <li>Turn the switch next to the campaign on.</li>
              </ol>
            </Card>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={base} className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white">Back to home</Link>
            <Link href={`${base}/new`} className="rounded-full border border-line px-5 py-2.5 text-sm font-medium hover:border-ink">Run another ad</Link>
          </div>
        </>
      ) : (
        <>
          <div className="text-sm text-muted">Last step</div>
          <h1 className="text-4xl font-bold lowercase tracking-tight">check your ad.</h1>
          <p className="mt-2">{d.why}</p>
        </>
      )}

      <Card className="mt-6">
        <Fact label="Promoting">{d.quick?.service ?? d.title}</Fact>
        <Fact label="Shown in">{[...new Set([...(g?.locations ?? []), ...(m?.adSets.flatMap((a) => a.locations) ?? [])])].join(", ")}</Fact>
        <Fact label="Spend">
          <b>{cur} {perDay} a day</b>{platforms.length > 1 ? " on each platform" : ""}, so at most {cur} {(perDay * platforms.length * 30).toLocaleString("en")} a month.
        </Fact>
        {d.quick?.url && <Fact label="Landing page"><a href={d.quick.url} className="underline" target="_blank" rel="noreferrer">{d.quick.url}</a></Fact>}
      </Card>

      {g && (
        <section className="mt-8">
          <h2 className="text-2xl font-bold lowercase tracking-tight">on google.</h2>
          <p className="mt-1 text-sm text-muted">Shows when someone searches for things like: {keywords.slice(0, 6).map((k) => `\u201c${k}\u201d`).join(", ")}{keywords.length > 6 ? ` and ${keywords.length - 6} more` : ""}.</p>
          <div className="mt-3 space-y-3">
            {g.adGroups.map((a) => (
              <GooglePreview key={a.name} headlines={a.headlines} descriptions={a.descriptions} url={a.finalUrl} />
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Google mixes the headlines to find the best ones, so the exact wording people see will vary.</p>
          {launched.has("google") && !allDone && <p className="mt-2 text-sm text-green-700">Created in Google Ads, paused.</p>}
        </section>
      )}

      {m && (
        <section className="mt-8">
          <h2 className="text-2xl font-bold lowercase tracking-tight">on facebook and instagram.</h2>
          <p className="mt-1 text-sm text-muted">Meta shows it to people in these places it thinks are most likely to get in touch. {m.ads.length} versions, so Meta can learn which works best.</p>
          <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-2">
            {m.ads.map((a) => <MetaPreview key={a.name} page={page} photo={photo?.url} ad={a} />)}
          </div>
          {launched.has("meta") && !allDone && <p className="mt-2 text-sm text-green-700">Created in Meta, paused.</p>}
          {!launched.has("meta") && d.quick && (
            <Card className={`mt-4 ${metaFinished ? "" : "border-ink"}`}>
              <h3 className="font-semibold">{metaFinished ? "Photo added ✓" : "Add a photo to finish this ad"}</h3>
              <p className="mt-1 text-sm text-muted">
                {metaFinished
                  ? "We'll create the ads with this photo and a simple contact form (name, email, phone). Leads from it arrive in Leads."
                  : "With a photo we create the whole ad for you, including a simple contact form. Without one, you'd add it in Meta Ads Manager yourself."}
              </p>
              <ActionForm action={setQuickPhotoAction.bind(null, ws.id, row.id)} submitLabel={metaFinished ? "Save changes" : "Save photo"} pendingLabel="Uploading…" className="mt-4">
                <PhotoPicker current={photo?.url} />
                <label className="mt-4 block text-sm">
                  <span className="block font-medium">Your privacy policy page</span>
                  <span className="block text-xs text-muted">Meta shows this link on the contact form. Check it opens.</span>
                  <input name="privacy" defaultValue={d.quick.privacyUrl ?? guessPrivacyUrl(ws.website)} className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-ink" />
                </label>
              </ActionForm>
            </Card>
          )}
        </section>
      )}

      {!allDone && (
        <>
          {tips.length > 0 && (
            <Card className="mt-8">
              <h2 className="font-semibold">Good to know</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{tips.map((b, i) => <li key={i}>{b}</li>)}</ul>
            </Card>
          )}
          {problems.length > 0 ? (
            <Card className="mt-6 border-red-200">
              <p className="text-sm text-red-700">Something in this ad needs fixing before it can be created: {problems.map((p) => p.message).join(" ")}</p>
              <Link href={`${base}/new`} className="mt-3 inline-block rounded-full bg-ink px-5 py-2 text-sm font-semibold text-white">Start again</Link>
            </Card>
          ) : (
            <Card className="mt-6 border-ink">
              <h2 className="text-lg font-semibold">Happy with it?</h2>
              <p className="mt-1 text-sm text-muted">We&apos;ll create it in your account switched off. Nothing is spent until you switch it on.</p>
              <ActionForm action={publishQuickAdAction.bind(null, ws.id, row.id)} submitLabel="Create my ad" pendingLabel="Creating your ad…" className="mt-4">
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" name="confirm" className="mt-0.5 h-4 w-4 accent-black" /> I&apos;ve checked the ad and the daily amount.
                </label>
              </ActionForm>
              <div className="mt-4 flex flex-wrap gap-4 text-sm">
                <Link href={`${base}/new`} className="text-muted underline">Start again with different answers</Link>
              </div>
            </Card>
          )}
        </>
      )}

      <details className="mt-8 text-sm">
        <summary className="cursor-pointer text-muted">Show all the details (for experts)</summary>
        <p className="mt-2 text-muted">
          Every keyword, headline and setting is on the <Link className="underline" href={`${base}/ads?tab=launch&plan=${row.id}`}>advanced campaign page</Link>.
        </p>
      </details>
    </div>
  );
}

export default function ReviewAdPage(props: PageProps<"/app/[ws]/new/[draft]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Review params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
