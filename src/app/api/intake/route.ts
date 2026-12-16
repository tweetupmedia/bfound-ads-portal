import { after } from "next/server";
import { cleanSubmission } from "@/lib/intake";
import { saveSubmission } from "@/lib/store";
import { runStrategyEngine } from "@/lib/strategy";
import { currentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { getCompanyWorkspace } from "@/lib/company";

// Blueprint generation runs after the response, within this route's time limit.
export const maxDuration = 300;

export async function POST(request: Request) {
  if (!(await currentUser())) return Response.json({ error: "Log in first." }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { data, errors } = cleanSubmission(body);
  if (Object.keys(errors).length > 0) {
    return Response.json({ error: "Some fields need attention", fields: errors }, { status: 422 });
  }
  try {
    const sub = await saveSubmission(data);
    // The latest brief drives the company's strategy, campaigns, content and advisor.
    const ws = await getCompanyWorkspace();
    await query(`UPDATE bf_workspaces SET intake_id = $1 WHERE id = $2`, [sub.id, ws.id]);
    after(() => runStrategyEngine(sub.id));
    return Response.json({ id: sub.id }, { status: 201 });
  } catch (e) {
    console.error("Failed to save intake", e);
    return Response.json({ error: "Could not save your brief. Please try again." }, { status: 500 });
  }
}
