// The health score moves as fixes get done. Each finished action adds an estimate by its impact;
// the next Advisor plan (written every Monday) measures the real score again.
import { query } from "./db";

export const IMPACT_POINTS: Record<string, number> = { High: 6, Medium: 4, Low: 2 };
/** Audit fixes have no impact rating: each one counts the same. */
export const AUDIT_FIX_POINTS = 4;

export function movedScore(base: number, gains: number[]) {
  const gained = gains.reduce((a, n) => a + n, 0);
  const now = Math.min(100, base + gained);
  return { base, gained: now - base, now };
}

/** Points for one advisor action by its impact. */
export const actionPoints = (impact: string) => IMPACT_POINTS[impact] ?? 3;

/** Measured scores of the last plans, oldest first, for the trend line. */
export async function scoreHistory(wsId: string, limit = 8) {
  const rows = await query<{ score: number; created_at: string }>(
    `SELECT (report->>'score')::int AS score, created_at FROM bf_advisor_reports WHERE workspace_id=$1 ORDER BY created_at DESC LIMIT $2`,
    [wsId, limit],
  );
  return rows.reverse();
}
