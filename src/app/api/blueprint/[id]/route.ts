import { getBlueprint } from "@/lib/store";
import { runStrategyEngine } from "@/lib/strategy";

export const maxDuration = 300;

// Status check used by the blueprint page while it is generating.
export async function GET(_req: Request, ctx: RouteContext<"/api/blueprint/[id]">) {
  const { id } = await ctx.params;
  const rec = await getBlueprint(id);
  if (!rec) return Response.json({ status: "missing" }, { status: 404 });
  return Response.json({ status: rec.status, updatedAt: rec.updatedAt });
}

// Team-only: regenerate a blueprint. Requires the x-admin-key header.
export async function POST(req: Request, ctx: RouteContext<"/api/blueprint/[id]">) {
  const key = process.env.ADMIN_KEY;
  if (!key || req.headers.get("x-admin-key") !== key) {
    return Response.json({ error: "Not allowed" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const rec = await runStrategyEngine(id);
  return Response.json({ status: rec.status, error: rec.error }, { status: rec.status === "ready" ? 200 : 500 });
}
