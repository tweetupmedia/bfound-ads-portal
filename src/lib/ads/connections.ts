import { randomUUID } from "node:crypto";
import { one, query } from "../db";
import { decrypt, encrypt } from "../secrets";

export type Platform = "google" | "meta";
export const isPlatform = (p: string): p is Platform => p === "google" || p === "meta";

export interface Connection {
  id: string;
  workspace_id: string;
  platform: Platform;
  status: "choose_account" | "active";
  token_enc: string;
  token_expires_at: string | null;
  account_id: string | null;
  account_name: string | null;
  currency: string | null;
  page_id: string | null;
  page_name: string | null;
  choices: {
    accounts?: { id: string; name: string; currency: string }[];
    pages?: { id: string; name: string }[];
  };
  created_at: string;
  /** Set when the account comes from environment variables (befound's own accounts) rather than a sign-in. */
  fromEnv?: boolean;
  token_plain?: string;
}

/**
 * befound's own accounts can be set once in Vercel instead of signing in:
 * Google: GOOGLE_ADS_REFRESH_TOKEN + GOOGLE_ADS_CUSTOMER_ID (plus the client ID/secret/developer token).
 * Meta: META_SYSTEM_USER_TOKEN + META_AD_ACCOUNT_ID (+ META_PAGE_ID for lead ads), from Business Settings > System users.
 */
export function envConnection(platform: Platform, wsId: string): Connection | null {
  const e = process.env;
  const base = { id: `env-${platform}`, workspace_id: wsId, status: "active" as const, token_enc: "", token_expires_at: null, choices: {}, created_at: "", fromEnv: true };
  if (platform === "google" && e.GOOGLE_ADS_REFRESH_TOKEN && e.GOOGLE_ADS_CUSTOMER_ID) {
    const id = e.GOOGLE_ADS_CUSTOMER_ID.replace(/-/g, "");
    return { ...base, platform, token_plain: e.GOOGLE_ADS_REFRESH_TOKEN, account_id: id, account_name: e.GOOGLE_ADS_ACCOUNT_NAME || `Google Ads ${id}`, currency: e.GOOGLE_ADS_CURRENCY || null, page_id: null, page_name: null };
  }
  if (platform === "meta" && e.META_SYSTEM_USER_TOKEN && e.META_AD_ACCOUNT_ID) {
    const id = e.META_AD_ACCOUNT_ID.replace(/^act_/, "");
    return { ...base, platform, token_plain: e.META_SYSTEM_USER_TOKEN, account_id: id, account_name: e.META_AD_ACCOUNT_NAME || `Meta ad account ${id}`, currency: e.META_CURRENCY || "USD", page_id: e.META_PAGE_ID || null, page_name: e.META_PAGE_NAME || (e.META_PAGE_ID ? `Page ${e.META_PAGE_ID}` : null) };
  }
  return null;
}

export async function saveConnectionToken(
  wsId: string,
  platform: Platform,
  token: string,
  expiresAt: Date | null,
  choices: Connection["choices"],
  userId: string,
) {
  await query(
    `INSERT INTO bf_ad_connections (id, workspace_id, platform, status, token_enc, token_expires_at, choices, connected_by)
     VALUES ($1,$2,$3,'choose_account',$4,$5,$6,$7)
     ON CONFLICT (workspace_id, platform) DO UPDATE SET status='choose_account', token_enc=EXCLUDED.token_enc,
       token_expires_at=EXCLUDED.token_expires_at, choices=EXCLUDED.choices, connected_by=EXCLUDED.connected_by,
       account_id=NULL, account_name=NULL, currency=NULL, page_id=NULL, page_name=NULL`,
    [randomUUID(), wsId, platform, encrypt(token), expiresAt?.toISOString() ?? null, JSON.stringify(choices), userId],
  );
}

export async function listConnections(wsId: string) {
  const rows = await query<Connection>(`SELECT * FROM bf_ad_connections WHERE workspace_id = $1`, [wsId]);
  return (["google", "meta"] as const)
    .map((p) => envConnection(p, wsId) ?? rows.find((r) => r.platform === p))
    .filter((c): c is Connection => Boolean(c));
}

export async function getConnection(wsId: string, platform: Platform) {
  return envConnection(platform, wsId) ?? one<Connection>(`SELECT * FROM bf_ad_connections WHERE workspace_id = $1 AND platform = $2`, [wsId, platform]);
}

export async function chooseAccount(wsId: string, platform: Platform, accountId: string, pageId: string | null) {
  const c = await getConnection(wsId, platform);
  if (!c) throw new Error("Not connected");
  const acc = c.choices.accounts?.find((a) => a.id === accountId);
  if (!acc) throw new Error("Pick one of the listed accounts");
  const page = pageId ? c.choices.pages?.find((p) => p.id === pageId) : null;
  if (pageId && !page) throw new Error("Pick one of the listed pages");
  await query(
    `UPDATE bf_ad_connections SET status='active', account_id=$1, account_name=$2, currency=$3, page_id=$4, page_name=$5 WHERE id=$6`,
    [acc.id, acc.name, acc.currency, page?.id ?? null, page?.name ?? null, c.id],
  );
}

export async function disconnect(wsId: string, platform: Platform) {
  await query(`DELETE FROM bf_ad_connections WHERE workspace_id = $1 AND platform = $2`, [wsId, platform]);
}

export const connectionToken = (c: Connection) => c.token_plain ?? decrypt(c.token_enc);

export async function recordLaunch(wsId: string, platform: Platform, status: string, summary: unknown, userId: string) {
  await query(`INSERT INTO bf_launches (id, workspace_id, platform, status, summary, created_by) VALUES ($1,$2,$3,$4,$5,$6)`, [
    randomUUID(),
    wsId,
    platform,
    status,
    JSON.stringify(summary),
    userId,
  ]);
}

export interface LaunchSummary {
  created: string[];
  warnings: string[];
  error?: string;
}

export async function listLaunches(wsId: string) {
  return query<{ id: string; platform: Platform; status: string; summary: LaunchSummary; created_at: string; user_name: string | null }>(
    `SELECT l.id, l.platform, l.status, l.summary, l.created_at, u.name AS user_name FROM bf_launches l
     LEFT JOIN bf_users u ON u.id = l.created_by WHERE l.workspace_id = $1 ORDER BY l.created_at DESC LIMIT 20`,
    [wsId],
  );
}
