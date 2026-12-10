import { NextResponse } from "next/server";
import { requireWorkspace } from "@/lib/crm";
import { isPlatform } from "@/lib/ads/connections";
import { googleAuthUrl, googleConfigured } from "@/lib/ads/google";
import { metaAuthUrl, metaConfigured } from "@/lib/ads/meta";
import { appUrl, signState } from "@/lib/secrets";

export async function GET(req: Request, ctx: RouteContext<"/api/oauth/[platform]/start">) {
  const { platform } = await ctx.params;
  if (!isPlatform(platform)) return new NextResponse("Unknown platform", { status: 404 });
  const wsId = new URL(req.url).searchParams.get("ws") ?? "";
  const { user, ws } = await requireWorkspace(wsId);
  const ready = platform === "google" ? googleConfigured() : metaConfigured();
  if (!ready) return NextResponse.redirect(`${appUrl()}/app/${ws.id}/ads?error=not_configured`);
  const state = signState({ ws: ws.id, uid: user.id, p: platform });
  const redirectUri = `${appUrl()}/api/oauth/${platform}/callback`;
  return NextResponse.redirect(platform === "google" ? googleAuthUrl(redirectUri, state) : metaAuthUrl(redirectUri, state));
}
