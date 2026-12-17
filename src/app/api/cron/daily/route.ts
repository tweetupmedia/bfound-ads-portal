import { after } from "next/server";
import { getCompanyWorkspace } from "@/lib/company";
import { latestReport } from "@/lib/overview";
import { claimJob, finishJob, isoWeek, sendDigest } from "@/lib/digest";

// Runs every day at 05:00 UTC (vercel.json). On Mondays it writes a fresh Advisor plan
// (if the last one is older than 6 days) and then emails the weekly digest.
// Vercel sends "Authorization: Bearer <CRON_SECRET>". ?run=plan|digest runs one part now (same secret).
export const maxDuration = 300;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  const run = new URL(req.url).searchParams.get("run");
  const monday = new Date().getUTCDay() === 1;
  const ws = await getCompanyWorkspace();
  const week = isoWeek();
  const out: Record<string, string> = {};

  if (run === "plan" || (!run && monday)) {
    const latest = await latestReport(ws.id);
    const fresh = latest && Date.now() - new Date(latest.created_at).getTime() < 6 * 86400_000;
    if (!process.env.ANTHROPIC_API_KEY) out.plan = "skipped: ANTHROPIC_API_KEY not set";
    else if (fresh && !run) out.plan = "skipped: plan is less than 6 days old";
    else if (!run && !(await claimJob("weekly-plan", week))) out.plan = "skipped: already ran this week";
    else {
      try {
        const { generateAdvice } = await import("@/lib/advisor");
        const id = await generateAdvice(ws, null);
        if (!run) await finishJob("weekly-plan", week, "done", id);
        out.plan = `written ${id}`;
        after(async () => {
          const { prepareAll, getAdvisorReportRow } = await import("@/lib/implement");
          const rep = await getAdvisorReportRow(ws.id, id);
          if (rep) await prepareAll(ws, "advisor", id, rep.report.actions.length);
        });
      } catch (e) {
        console.error("Weekly plan failed", e);
        if (!run) await finishJob("weekly-plan", week, "failed");
        out.plan = `failed: ${(e as Error).message}`;
      }
    }
  }

  if (run === "digest" || (!run && monday)) {
    if (!run && !(await claimJob("digest", week))) out.digest = "skipped: already sent this week";
    else {
      try {
        const r = await sendDigest(ws);
        if (!run) await finishJob("digest", week, r.sent ? "done" : "skipped", r.sent ? "" : r.reason);
        out.digest = r.sent ? "sent" : `not sent: ${r.reason}`;
      } catch (e) {
        console.error("Digest failed", e);
        if (!run) await finishJob("digest", week, "failed");
        out.digest = `failed: ${(e as Error).message}`;
      }
    }
  }

  return Response.json({ week, monday, ...out });
}
