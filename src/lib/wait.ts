// How long something has waited. No database imports: safe to use from any component.

/** Minutes since a time (server-rendered pages: "now" is the request time). */
export const minutesSince = (since: string | Date) => (Date.now() - new Date(since).getTime()) / 60000;

/** "12m", "3h", "2d": how long something has been waiting. */
export function waitLabel(since: string | Date) {
  const mins = Math.max(0, Math.round(minutesSince(since)));
  if (mins < 60) return `${mins}m`;
  if (mins < 48 * 60) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
}

/** "25 min", "3.5 h", "2 days" for a duration in minutes. */
export const minsLabel = (m: number) => (m < 60 ? `${Math.round(m)} min` : m < 48 * 60 ? `${(m / 60).toFixed(m < 600 ? 1 : 0)} h` : `${Math.round(m / 1440)} days`);
