// Database access. Production uses Postgres (Neon, via DATABASE_URL).
// Without DATABASE_URL, a local embedded Postgres (PGlite) in ./.data is used for development.
import { SCHEMA } from "./schema";

type Row = Record<string, unknown>;
type Runner = (text: string, params?: unknown[]) => Promise<Row[]>;

const g = globalThis as unknown as { __befoundDb?: Promise<Runner> };

async function createRunner(): Promise<Runner> {
  const url = process.env.DATABASE_URL;
  let run: Runner;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    run = async (text, params = []) => (await sql.query(text, params)) as Row[];
  } else {
    if (process.env.VERCEL) throw new Error("DATABASE_URL is not set. Connect a Postgres database in Vercel.");
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = process.env.PGLITE_DIR ?? "./.data/pglite";
    (await import("node:fs")).mkdirSync(dir, { recursive: true });
    const db = new PGlite(dir);
    run = async (text, params = []) => (await db.query<Row>(text, params)).rows;
  }
  for (const stmt of SCHEMA) await run(stmt);
  return run;
}

function runner(): Promise<Runner> {
  g.__befoundDb ??= createRunner().catch((e) => {
    g.__befoundDb = undefined;
    throw e;
  });
  return g.__befoundDb;
}

export async function query<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  // Database reads are request-time work: tell Next.js not to prerender past this point.
  try {
    const { connection } = await import("next/server");
    await connection();
  } catch {
    // Outside a request (after() callbacks, scripts): nothing to opt out of.
  }
  const run = await runner();
  return (await run(text, params)) as T[];
}

export async function one<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}
