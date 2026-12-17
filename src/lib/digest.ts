// The Monday digest: last week's leads, reply speed, ad results, what got done, and the one next action.
// Plus the weekly job that writes a fresh Advisor plan, so there is always something new on Monday.
import { query } from "./db";
import { minsLabel, replyStats, type Workspace } from "./crm";
import { leadsByWeek, planProgress } from "./overview";
import { connectionToken, listConnections } from "./ads/connections";
import { googlePerformance, metaPerformance } from "./ads/launch";
import { appUrl, button, esc, layout, sendEmail } from "./notify";

/** Runs a named job at most once per period (e.g. once per ISO week). Returns false if it already ran. */
export async function claimJob(name: string, period: string) {
  const rows = await query(`INSERT INTO bf_job_runs (name, period, status) VALUES ($1,$2,'running') ON CONFLICT DO NOTHING RETURNING name`, [name, period]);
  return rows.length > 0;
}
export const finishJob = (name: string, period: string, status: "done" | "failed" | "skipped", detail = "") =>
  status === "failed"
    ? // Let a failed run try again next time.
      query(`DELETE FROM bf_job_runs WHERE name=$1 AND period=$2`, [name, period])
    : query(`UPDATE bf_job_runs SET status=$3, detail=$4 WHERE name=$1 AND period=$2`, [name, period, status, detail.slice(0, 2000)]);

/** "2026-W51": the ISO week a date falls in. */
export function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const wk = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(wk).padStart(2, "0")}`;
}

export interface Digest {
  subject: string;
  html: string;
  text: string;
}

export async function buildDigest(ws: Workspace): Promise<Digest> {
  const base = `${appUrl()}/app/${ws.id}`;
  const [leads, reply, plan, doneRows, wonRow, conns] = await Promise.all([
    leadsByWeek(ws.id),
    replyStats(ws.id),
    planProgress(ws.id),
    query<{ suggestion: string; applied: unknown }>(
      `SELECT suggestion, applied FROM bf_implementations WHERE workspace_id=$1 AND status='done' AND done_at > now() - interval '7 days' ORDER BY done_at`,
      [ws.id],
    ),
    query<{ n: number }>(`SELECT count(*)::int AS n FROM bf_leads WHERE workspace_id=$1 AND stage='won' AND updated_at > now() - interval '7 days'`, [ws.id]),
    listConnections(ws.id),
  ]);

  const ads: { label: string; spend: number; leads: number; currency: string; error?: string }[] = [];
  for (const c of conns.filter((c) => c.status === "active" && c.account_id)) {
    const label = c.platform === "google" ? "Google Ads" : "Meta";
    try {
      const t = connectionToken(c);
      const rows = c.platform === "google" ? await googlePerformance(t, c.account_id!, 7) : await metaPerformance(t, c.account_id!, 7);
      ads.push({ label, currency: c.currency ?? "", spend: rows.reduce((a, r) => a + r.spend, 0), leads: rows.reduce((a, r) => a + r.platformLeads, 0) });
    } catch (e) {
      ads.push({ label, currency: c.currency ?? "", spend: 0, leads: 0, error: (e as Error).message });
    }
  }

  const delta = leads.thisWeek - leads.lastWeek;
  const money = (n: number, cur: string) => `${cur} ${n.toLocaleString("en", { maximumFractionDigits: 0 })}`.trim();
  const stat = (big: string, small: string) =>
    `<td style="padding:8px 16px 8px 0;vertical-align:top"><div style="font-size:28px;font-weight:700">${esc(big)}</div><div style="font-size:12px;color:#6b6b6b">${esc(small)}</div></td>`;
  const next = plan?.actions.find((a) => a.status !== "done");
  const scoreText = plan ? (plan.score.now > plan.score.base ? `${plan.score.base} → ${plan.score.now}` : `${plan.score.now}`) : "–";

  const sections: string[] = [];
  sections.push(
    `<table><tr>${stat(String(leads.thisWeek), `leads this week (${delta === 0 ? "same as" : `${delta > 0 ? "+" : ""}${delta} vs`} last week)`)}${stat(
      reply.medianMins == null ? "–" : minsLabel(reply.medianMins),
      "usual first reply",
    )}${stat(scoreText, "health score /100")}</tr></table>`,
  );
  if (leads.newLeads)
    sections.push(`<p style="background:#fef2f2;color:#b91c1c;border-radius:12px;padding:10px 12px;font-size:14px"><b>${leads.newLeads} lead${leads.newLeads === 1 ? "" : "s"} still waiting for a reply.</b> ${button(`${base}/leads?stage=new`, "Reply now", true)}</p>`);
  if (wonRow[0]?.n) sections.push(`<p style="font-size:14px">🏆 ${wonRow[0].n} deal${wonRow[0].n === 1 ? "" : "s"} won this week.</p>`);
  if (ads.length)
    sections.push(
      `<h2 style="font-size:16px;margin:20px 0 6px">ads, last 7 days</h2><table style="font-size:14px">${ads
        .map((a) =>
          a.error
            ? `<tr><td style="padding:2px 12px 2px 0">${a.label}</td><td style="color:#b91c1c">couldn't load</td></tr>`
            : `<tr><td style="padding:2px 12px 2px 0">${a.label}</td><td>${money(a.spend, a.currency)} spent · ${Math.round(a.leads)} leads · ${a.leads ? `${money(a.spend / a.leads, a.currency)} per lead` : "no leads"}</td></tr>`,
        )
        .join("")}</table>`,
    );
  sections.push(
    `<h2 style="font-size:16px;margin:20px 0 6px">done last week</h2>${
      doneRows.length
        ? `<ul style="font-size:14px;padding-left:18px;margin:0">${doneRows.map((d) => `<li>${esc(d.suggestion.split(/[(:.]/)[0].trim().slice(0, 120))}${d.applied ? " (applied in Google Ads)" : ""}</li>`).join("")}</ul>`
        : `<p style="font-size:14px;color:#6b6b6b;margin:0">Nothing marked done. One fix this week moves the score.</p>`
    }`,
  );
  if (next)
    sections.push(
      `<h2 style="font-size:16px;margin:20px 0 6px">the one thing to do this week</h2><p style="font-size:14px;margin:0 0 8px"><b>${esc(next.title)}</b><br><span style="color:#6b6b6b">${esc(next.impact)} impact · ${esc(next.area)} · ${esc(next.effort)}</span></p>${button(`${base}/advisor?step=${next.index}`, "Open it", true)}`,
    );
  else if (plan) sections.push(`<p style="font-size:14px">Every action in the plan is done. 🎉</p>`);
  sections.push(`<div style="margin-top:16px">${button(base, "Open the portal")}</div>`);

  const text = [
    `Your week at ${ws.name}`,
    `Leads this week: ${leads.thisWeek} (${delta >= 0 ? "+" : ""}${delta} vs last week)`,
    `Still waiting for a reply: ${leads.newLeads}`,
    `Usual first reply: ${reply.medianMins == null ? "no data" : minsLabel(reply.medianMins)}`,
    `Health score: ${scoreText}`,
    ...ads.map((a) => (a.error ? `${a.label}: couldn't load` : `${a.label} (7 days): ${money(a.spend, a.currency)} spent, ${Math.round(a.leads)} leads`)),
    `Done last week: ${doneRows.length ? doneRows.map((d) => d.suggestion.split(/[(:.]/)[0].trim()).join("; ") : "nothing"}`,
    next ? `Do this week: ${next.title} (${base}/advisor?step=${next.index})` : "",
    base,
  ]
    .filter(Boolean)
    .join("\n");
  return {
    subject: `Your week: ${leads.thisWeek} lead${leads.thisWeek === 1 ? "" : "s"}${plan ? `, score ${plan.score.now}` : ""}${leads.newLeads ? `, ${leads.newLeads} waiting` : ""}`,
    html: layout("your week.", sections.join("")),
    text,
  };
}

export async function sendDigest(ws: Workspace) {
  const d = await buildDigest(ws);
  return sendEmail(d);
}
