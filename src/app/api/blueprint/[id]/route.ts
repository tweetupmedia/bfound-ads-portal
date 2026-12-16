import { getBlueprint } from "@/lib/store";
import { runStrategyEngine } from "@/lib/strategy";
import { currentUser } from "@/lib/auth";

export const maxDuration = 300;

// Status check used by the blueprint page while it is generating.
export async function GET(_req: Request, ctx: RouteContext<"/api/blueprint/[id]">) {
  if (!(await currentUser())) return Response.json({ error: "Log in first." }, { status: 401 });
  const { id } = await ctx.params;
  const rec = await getBlueprint(id);
  if (!rec) return Response.json({ status: "missing" }, { status: 404 });
  return Response.json({ status: rec.status, updatedAt: rec.updatedAt });
}

// Regenerate a blueprint. Team only.
export async function POST(_req: Request, ctx: RouteContext<"/api/blueprint/[id]">) {
  if (!(await currentUser())) return Response.json({ error: "Log in first." }, { status: 401 });
  const { id } = await ctx.params;
  const rec = await runStrategyEngine(id);
  return Response.json({ status: rec.status, error: rec.error }, { status: rec.status === "ready" ? 200 : 500 });
}
