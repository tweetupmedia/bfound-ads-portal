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
    `INSERT INTO ad_connections (id, workspace_id, platform, status, token_enc, token_expires_at, choices, connected_by)
     VALUES ($1,$2,$3,'choose_account',$4,$5,$6,$7)
     ON CONFLICT (workspace_id, platform) DO UPDATE SET status='choose_account', token_enc=EXCLUDED.token_enc,
       token_expires_at=EXCLUDED.token_expires_at, choices=EXCLUDED.choices, connected_by=EXCLUDED.connected_by,
       account_id=NULL, account_name=NULL, currency=NULL, page_id=NULL, page_name=NULL`,
    [randomUUID(), wsId, platform, encrypt(token), expiresAt?.toISOString() ?? null, JSON.stringify(choices), userId],
  );
}

export async function listConnections(wsId: string) {
  return query<Connection>(`SELECT * FROM ad_connections WHERE workspace_id = $1`, [wsId]);
}

export async function getConnection(wsId: string, platform: Platform) {
  return one<Connection>(`SELECT * FROM ad_connections WHERE workspace_id = $1 AND platform = $2`, [wsId, platform]);
}

export async function chooseAccount(wsId: string, platform: Platform, accountId: string, pageId: string | null) {
  const c = await getConnection(wsId, platform);
  if (!c) throw new Error("Not connected");
  const acc = c.choices.accounts?.find((a) => a.id === accountId);
  if (!acc) throw new Error("Pick one of the listed accounts");
  const page = pageId ? c.choices.pages?.find((p) => p.id === pageId) : null;
  if (pageId && !page) throw new Error("Pick one of the listed pages");
  await query(
    `UPDATE ad_connections SET status='active', account_id=$1, account_name=$2, currency=$3, page_id=$4, page_name=$5 WHERE id=$6`,
    [acc.id, acc.name, acc.currency, page?.id ?? null, page?.name ?? null, c.id],
  );
}

export async function disconnect(wsId: string, platform: Platform) {
  await query(`DELETE FROM ad_connections WHERE workspace_id = $1 AND platform = $2`, [wsId, platform]);
}

export const connectionToken = (c: Connection) => decrypt(c.token_enc);

export async function recordLaunch(wsId: string, platform: Platform, status: string, summary: unknown, userId: string) {
  await query(`INSERT INTO launches (id, workspace_id, platform, status, summary, created_by) VALUES ($1,$2,$3,$4,$5,$6)`, [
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
    `SELECT l.id, l.platform, l.status, l.summary, l.created_at, u.name AS user_name FROM launches l
     LEFT JOIN users u ON u.id = l.created_by WHERE l.workspace_id = $1 ORDER BY l.created_at DESC LIMIT 20`,
    [wsId],
  );
}
