import { headers } from "next/headers";
import { listMembers, requireWorkspace } from "@/lib/crm";
import { addMemberAction } from "../../actions";
import ActionForm from "@/components/ActionForm";
import { Card, Field, inputCls } from "@/components/ui";

export default async function SettingsPage({ params }: PageProps<"/app/[ws]/settings">) {
  const { ws: wsId } = await params;
  const { ws } = await requireWorkspace(wsId);
  const members = await listMembers(ws.id);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const captureUrl = `${origin}/api/capture/${ws.ingest_token}`;
  const formSnippet = `<form action="${captureUrl}" method="POST">
  <input name="name" placeholder="Your name" required>
  <input name="email" type="email" placeholder="Email">
  <input name="phone" placeholder="Phone">
  <textarea name="message" placeholder="How can we help?"></textarea>
  <input type="hidden" name="_redirect" value="https://yoursite.com/thank-you">
  <input name="_gotcha" style="display:none">
  <button>Send</button>
</form>`;

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <h1 className="text-4xl font-bold lowercase tracking-tight">settings.</h1>

      <Card className="mt-6">
        <h2 className="font-semibold">Capture leads automatically</h2>
        <p className="mt-1 text-sm text-muted">
          Send website form submissions here and they land in your lead inbox, tagged with their campaign. Works with any
          HTML form, Zapier, Make, Webflow, WordPress or Elementor webhooks. Meta lead form leads arrive automatically once
          a Facebook Page is picked on the Campaigns page.
        </p>
        <div className="mt-4">
          <div className="text-xs font-semibold uppercase text-muted">Your capture link (keep it private)</div>
          <code className="mt-1 block break-all rounded-lg bg-black/[0.04] p-3 text-xs">{captureUrl}</code>
        </div>
        <div className="mt-4">
          <div className="text-xs font-semibold uppercase text-muted">Paste-in HTML form</div>
          <pre className="mt-1 overflow-x-auto rounded-lg bg-black/[0.04] p-3 text-xs">{formSnippet}</pre>
        </div>
        <p className="mt-3 text-xs text-muted">
          Accepted fields: name (or first_name and last_name), email, phone, message, campaign or utm_campaign, ad or
          utm_content, value. Anything else is saved in the lead&apos;s message.
        </p>
      </Card>

      <Card className="mt-6">
        <h2 className="font-semibold">Google Ads lead forms</h2>
        <p className="mt-1 text-sm text-muted">
          In Google Ads, open the lead form, go to Lead delivery, and add a webhook with this URL and key. Use &quot;Send test
          data&quot; to check it.
        </p>
        <div className="mt-3 text-xs font-semibold uppercase text-muted">Webhook URL</div>
        <code className="mt-1 block break-all rounded-lg bg-black/[0.04] p-3 text-xs">{`${origin}/api/webhooks/google-leads/${ws.ingest_token}`}</code>
        <div className="mt-3 text-xs font-semibold uppercase text-muted">Key</div>
        <code className="mt-1 block break-all rounded-lg bg-black/[0.04] p-3 text-xs">{ws.ingest_token}</code>
      </Card>

      <Card className="mt-6">
        <h2 className="font-semibold">People with access</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {members.map((m) => (
            <li key={m.id} className="flex justify-between py-2">
              <span>{m.name} <span className="text-muted">· {m.email}</span></span>
              <span className="text-muted">{m.role}</span>
            </li>
          ))}
          {members.length === 0 && <li className="py-2 text-muted">Only the befound team so far.</li>}
        </ul>
        <ActionForm action={addMemberAction.bind(null, ws.id)} submitLabel="Add person" resetOnSuccess className="mt-4">
          <Field label="Their account email"><input name="email" type="email" required className={`${inputCls} max-w-sm`} /></Field>
        </ActionForm>
      </Card>
    </div>
  );
}
