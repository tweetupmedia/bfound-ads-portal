import { getCompanyWorkspace } from "@/lib/company";
import { claimJob, finishJob, isoWeek } from "@/lib/digest";

// Runs Mondays at 04:00 UTC (vercel.json), an hour before the weekly Advisor plan, so the plan
// can use fresh competitor intel. Vercel sends "Authorization: Bearer <CRON_SECRET>". ?force=1 runs it now.
export const maxDuration = 300;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  const force = new URL(req.url).searchParams.get("force") === "1";
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ competitors: "skipped: ANTHROPIC_API_KEY not set" });
  const ws = await getCompanyWorkspace();
  const week = isoWeek();
  if (!force && !(await claimJob("competitor-intel", week))) return Response.json({ week, competitors: "skipped: already ran this week" });
  try {
    const { runCompetitorIntel } = await import("@/lib/competitors");
    const id = await runCompetitorIntel(ws, null);
    if (!force) await finishJob("competitor-intel", week, "done", id);
    return Response.json({ week, competitors: `written ${id}` });
  } catch (e) {
    console.error("Competitor intel failed", e);
    if (!force) await finishJob("competitor-intel", week, "failed");
    return Response.json({ week, competitors: `failed: ${(e as Error).message}` }, { status: 500 });
  }
}
