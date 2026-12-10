import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { isPlatform, saveConnectionToken } from "@/lib/ads/connections";
import { googleExchangeCode, googleListAccounts } from "@/lib/ads/google";
import { metaExchangeCode, metaListAccounts } from "@/lib/ads/meta";
import { appUrl, verifyState } from "@/lib/secrets";

export const maxDuration = 60;

export async function GET(req: Request, ctx: RouteContext<"/api/oauth/[platform]/callback">) {
  const { platform } = await ctx.params;
  const url = new URL(req.url);
  const state = verifyState(url.searchParams.get("state") ?? "");
  if (!isPlatform(platform) || !state || state.p !== platform) return new NextResponse("This sign-in link expired. Start again from the Ads page.", { status: 400 });
  const back = (q: string) => NextResponse.redirect(`${appUrl()}/app/${state.ws}/ads?${q}`);
  const user = await currentUser();
  if (!user || user.id !== state.uid) return new NextResponse("Log in as the person who started the connection, then try again.", { status: 403 });
  const code = url.searchParams.get("code");
  if (!code) return back(`error=${encodeURIComponent(url.searchParams.get("error_description") ?? url.searchParams.get("error") ?? "denied")}`);
  const redirectUri = `${appUrl()}/api/oauth/${platform}/callback`;
  try {
    if (platform === "google") {
      const { refreshToken } = await googleExchangeCode(code, redirectUri);
      const accounts = await googleListAccounts(refreshToken);
      await saveConnectionToken(state.ws, "google", refreshToken, null, { accounts: accounts.map(({ id, name, currency }) => ({ id, name, currency })) }, user.id);
    } else {
      const { token, expiresAt } = await metaExchangeCode(code, redirectUri);
      const { accounts, pages } = await metaListAccounts(token);
      await saveConnectionToken(state.ws, "meta", token, expiresAt, { accounts: accounts.map(({ id, name, currency }) => ({ id, name, currency })), pages }, user.id);
    }
  } catch (e) {
    return back(`error=${encodeURIComponent((e as Error).message)}`);
  }
  return back(`connected=${platform}`);
}
