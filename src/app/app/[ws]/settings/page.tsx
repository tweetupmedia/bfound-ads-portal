import { headers } from "next/headers";
import { requireWorkspace } from "@/lib/crm";
import { teamEmails } from "@/lib/auth";
import { query } from "@/lib/db";
import { Card } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { alertRecipients } from "@/lib/notify";
import { sendDigestNowAction, testAlertAction } from "../../engagement-actions";

// What is switched on. Only shows whether each key is set, never its value.
function setupChecks() {
  const has = (...k: string[]) => k.every((n) => !!process.env[n]);
  return [
    { name: "Database", ok: has("DATABASE_URL"), need: "DATABASE_URL" },
    { name: "File storage for briefs", ok: has("BLOB_READ_WRITE_TOKEN"), need: "BLOB_READ_WRITE_TOKEN" },
    { name: "Team login list", ok: has("TEAM_EMAILS") || has("AGENCY_EMAILS"), need: "TEAM_EMAILS" },
    { name: "Token encryption", ok: has("TOKEN_ENCRYPTION_KEY"), need: "TOKEN_ENCRYPTION_KEY" },
    { name: "Claude (strategy, content, advisor)", ok: has("ANTHROPIC_API_KEY"), need: "ANTHROPIC_API_KEY" },
    {
      name: "Meta ads account",
      ok: has("META_SYSTEM_USER_TOKEN", "META_AD_ACCOUNT_ID") || has("META_APP_ID", "META_APP_SECRET"),
      need: "META_SYSTEM_USER_TOKEN, META_AD_ACCOUNT_ID, META_PAGE_ID",
    },
    { name: "Meta lead form webhook", ok: has("META_APP_SECRET", "META_WEBHOOK_VERIFY_TOKEN"), need: "META_APP_SECRET, META_WEBHOOK_VERIFY_TOKEN" },
    {
      name: "Google Ads account",
      ok: has("GOOGLE_ADS_CLIENT_ID", "GOOGLE_ADS_CLIENT_SECRET"),
      need: "GOOGLE_ADS_CLIENT_ID, GOOGLE_ADS_CLIENT_SECRET",
    },
    { name: "Email alerts and Monday digest", ok: has("RESEND_API_KEY"), need: "RESEND_API_KEY (from resend.com)" },
    { name: "Weekly plan and digest schedule", ok: has("CRON_SECRET"), need: "CRON_SECRET" },
    { name: "Competitor Meta ads (Ad Library)", ok: has("META_AD_LIBRARY_TOKEN"), need: "META_AD_LIBRARY_TOKEN (after ID check at facebook.com/ID)" },
  ];
}

export default async function SettingsPage({ params }: PageProps<"/app/[ws]/settings">) {
  const { ws: wsId } = await params;
  const { ws } = await requireWorkspace(wsId);
  const users = await query<{ name: string; email: string }>(`SELECT name, email FROM bf_users ORDER BY name`);
  const team = teamEmails();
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
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-4xl font-bold lowercase tracking-tight">settings.</h1>

      <Card className="mt-6">
        <h2 className="font-semibold">Setup status</h2>
        <p className="mt-1 text-sm text-muted">What is switched on. Missing keys are added in Vercel, then redeploy.</p>
        <ul className="mt-3 divide-y divide-line text-sm">
          {setupChecks().map((c) => (
            <li key={c.name} className="flex items-start justify-between gap-4 py-2">
              <span>{c.name}{!c.ok && <span className="block text-xs text-muted">needs {c.need}</span>}</span>
              <span className={c.ok ? "font-semibold" : "text-muted"}>{c.ok ? "✓ on" : "not set"}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="mt-6">
        <h2 className="font-semibold">Alerts and weekly digest</h2>
        <p className="mt-1 text-sm text-muted">
          Each new lead from a form is emailed to the team straight away, with one-tap WhatsApp and call buttons. Every Monday
          morning the Advisor writes a fresh plan and a short digest of the week is emailed.
        </p>
        <p className="mt-2 text-sm">
          Sent to: {alertRecipients().length ? alertRecipients().join(", ") : <span className="text-muted">nobody yet</span>}
          <span className="block text-xs text-muted">Set with <code>ALERT_EMAILS</code> in Vercel (comma-separated), otherwise everyone on <code>TEAM_EMAILS</code>.</span>
        </p>
        <div className="mt-2 flex flex-wrap gap-x-6">
          <ActionForm action={testAlertAction.bind(null, ws.id)} submitLabel="Send a test alert" pendingLabel="Sending…" />
          <ActionForm action={sendDigestNowAction.bind(null, ws.id)} submitLabel="Send this week's digest now" pendingLabel="Sending…" />
        </div>
      </Card>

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
        <h2 className="font-semibold">Team</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {users.map((m) => (
            <li key={m.email} className="flex justify-between py-2">
              <span>{m.name} <span className="text-muted">· {m.email}</span></span>
              <span className="text-muted">{team.length && !team.includes(m.email) ? "no access" : "team"}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted">
          To add or remove someone, edit <code>TEAM_EMAILS</code> in Vercel. People on that list can sign up at /signup.
        </p>
      </Card>

      <Card className="mt-6">
        <h2 className="font-semibold">Company</h2>
        <p className="mt-1 text-sm">{ws.name}{ws.website && <span className="text-muted"> · {ws.website}</span>}</p>
        <p className="mt-1 text-sm text-muted">Set with <code>COMPANY_NAME</code> and <code>COMPANY_WEBSITE</code> in Vercel.</p>
      </Card>
    </div>
  );
}
