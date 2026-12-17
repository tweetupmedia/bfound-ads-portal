import Link from "next/link";
import { requireWorkspace } from "@/lib/crm";
import { getBrandKit, listContent } from "@/lib/content";
import { KINDS } from "@/lib/content-schema";
import { generateContentAction } from "../../actions";
import ActionForm from "@/components/ActionForm";
import { Card, EmptyState, Field, fmtDate, inputCls } from "@/components/ui";

// Generation runs inside these server actions and can take a couple of minutes.
export const maxDuration = 300;

const WAIT = "Writing... about 1-2 minutes";

export default async function ContentPage({ params }: PageProps<"/app/[ws]/content">) {
  const { ws: wsId } = await params;
  const { ws } = await requireWorkspace(wsId);
  const [{ kit, saved }, items] = await Promise.all([getBrandKit(ws), listContent(ws.id)]);
  const kitFilled = Object.values(kit).filter(Boolean).length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-4xl font-bold lowercase tracking-tight">content studio.</h1>
      <p className="mt-1 text-muted">Get the profile and creatives right before the ads go live.</p>

      <Card className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold">Brand kit</h2>
          <p className="text-sm text-muted">
            {saved
              ? `${kitFilled} of 11 sections filled. Everything below is written from it.`
              : "Not saved yet. Start here: everything the studio writes follows your brand kit."}
          </p>
        </div>
        <Link href={`/app/${ws.id}/content/brand`} className="rounded-full bg-ink px-5 py-2 text-sm font-semibold text-white">
          {saved ? "Edit brand kit" : "Set up brand kit"}
        </Link>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <h2 className="font-semibold">1. Profile audit</h2>
          <p className="mt-1 text-sm text-muted">Scores your Instagram or Facebook profile and lists what to fix before ads send people there.</p>
          <ActionForm action={generateContentAction.bind(null, ws.id, "audit")} submitLabel="Audit profile" pendingLabel={WAIT} className="mt-4 space-y-3">
            <Field label="Platform">
              <select name="platform" className={inputCls}><option>Instagram</option><option>Facebook</option></select>
            </Field>
            <Field label="Handle or page"><input name="handle" defaultValue={kit.instagram ?? ""} className={inputCls} placeholder="@yourbrand" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Followers"><input name="followers" className={inputCls} /></Field>
              <Field label="Posts per week"><input name="frequency" className={inputCls} /></Field>
            </div>
            <Field label="Current bio"><textarea name="bio" rows={2} className={inputCls} /></Field>
            <Field label="Recent posts">
              <textarea name="posts" rows={4} className={inputCls} placeholder="Paste captions of your last 6-12 posts, or describe them (format, topic, likes)." />
            </Field>
          </ActionForm>
        </Card>

        <Card>
          <h2 className="font-semibold">2. Ad creatives</h2>
          <p className="mt-1 text-sm text-muted">Meta and Google ad copy in several angles, with visual briefs, image prompts and reel scripts.</p>
          <ActionForm action={generateContentAction.bind(null, ws.id, "creatives")} submitLabel="Create ad creatives" pendingLabel={WAIT} className="mt-4 space-y-3">
            <Field label="Goal">
              <select name="goal" className={inputCls}>
                <option>Leads</option><option>Sales</option><option>Calls / WhatsApp</option><option>Store visits</option><option>Awareness</option>
              </select>
            </Field>
            <Field label="What to promote"><input name="focus" className={inputCls} placeholder="e.g. free design consultation" /></Field>
            <Field label="Platforms">
              <select name="platforms" className={inputCls}><option>Meta and Google</option><option>Meta only</option><option>Google only</option></select>
            </Field>
            <Field label="Extra direction"><textarea name="notes" rows={3} className={inputCls} placeholder="Seasonal offer, competitor angle, assets you have..." /></Field>
          </ActionForm>
        </Card>

        <Card>
          <h2 className="font-semibold">3. Content calendar</h2>
          <p className="mt-1 text-sm text-muted">Ready-to-post organic content that warms up your audience before ads and backs them up after.</p>
          <ActionForm action={generateContentAction.bind(null, ws.id, "calendar")} submitLabel="Plan content" pendingLabel={WAIT} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Weeks">
                <select name="weeks" defaultValue="4" className={inputCls}><option>2</option><option>4</option><option>6</option></select>
              </Field>
              <Field label="Posts per week">
                <select name="perWeek" defaultValue="4" className={inputCls}><option>3</option><option>4</option><option>5</option><option>7</option></select>
              </Field>
            </div>
            <Field label="Start date"><input name="start" type="date" className={inputCls} /></Field>
            <Field label="Ads go live"><input name="adsLaunch" type="date" className={inputCls} /></Field>
            <Field label="Events or focus"><textarea name="notes" rows={2} className={inputCls} placeholder="Launches, holidays, promotions..." /></Field>
          </ActionForm>
        </Card>
      </div>

      <h2 className="mt-12 text-2xl font-bold lowercase tracking-tight">library.</h2>
      {items.length === 0 ? (
        <div className="mt-3"><EmptyState title="nothing here yet." text="Pick one of the three tools above. Start with the profile audit if the ads will send people to Instagram or Facebook." /></div>
      ) : (
        <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-white">
          {items.map((i) => (
            <Link key={i.id} href={`/app/${ws.id}/content/${i.id}`} className="flex items-center justify-between gap-4 border-b border-line px-5 py-3 last:border-0 hover:bg-black/[0.02]">
              <span>
                <span className="font-medium">{i.title}</span>
                <span className="ml-2 text-sm text-muted">{KINDS[i.kind].label}</span>
              </span>
              <span className="flex items-center gap-3 text-sm">
                <span className={`rounded-full px-2.5 py-0.5 text-xs ${i.status === "approved" ? "bg-green-100 text-green-800" : "bg-black/5"}`}>{i.status}</span>
                <span className="text-muted">{fmtDate(i.created_at)}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
