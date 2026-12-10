import { get, list, put } from "@vercel/blob";
import type { IntakeData } from "./intake";
import type { Blueprint } from "./blueprint-schema";

export interface Submission {
  id: string;
  createdAt: string;
  status: "new" | "in_review" | "blueprint_ready" | "launched";
  data: IntakeData;
}

export interface ScanSummary {
  pages: { url: string; title: string }[];
  error?: string;
}

export interface BlueprintRecord {
  id: string; // same as the submission id
  status: "generating" | "ready" | "failed";
  updatedAt: string;
  error?: string;
  scan?: ScanSummary;
  blueprint?: Blueprint;
}

const INTAKES = "intakes/";
const BLUEPRINTS = "blueprints/";

// Fallback for local development without a Blob store.
const g = globalThis as unknown as { __befound?: Map<string, string> };
const memory: Map<string, string> = (g.__befound ??= new Map());

const hasBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

async function writeJson(path: string, value: unknown) {
  const body = JSON.stringify(value);
  if (!hasBlob()) {
    memory.set(path, body);
    return;
  }
  await put(path, body, {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

async function readJson<T>(path: string): Promise<T | null> {
  if (!hasBlob()) {
    const v = memory.get(path);
    return v ? (JSON.parse(v) as T) : null;
  }
  const r = await get(path, { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return null;
  return (await new Response(r.stream).json()) as T;
}

async function listPaths(prefix: string): Promise<string[]> {
  if (!hasBlob()) return [...memory.keys()].filter((k) => k.startsWith(prefix));
  const { blobs } = await list({ prefix, limit: 500 });
  return blobs.map((b) => b.pathname);
}

const isId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function saveSubmission(data: IntakeData): Promise<Submission> {
  const sub: Submission = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    status: "new",
    data,
  };
  await writeJson(`${INTAKES}${sub.id}.json`, sub);
  return sub;
}

export async function updateSubmission(sub: Submission) {
  await writeJson(`${INTAKES}${sub.id}.json`, sub);
}

export async function getSubmission(id: string): Promise<Submission | null> {
  if (!isId(id)) return null;
  return readJson<Submission>(`${INTAKES}${id}.json`);
}

export async function listSubmissions(): Promise<Submission[]> {
  const paths = await listPaths(INTAKES);
  const subs = await Promise.all(paths.map((p) => readJson<Submission>(p)));
  return subs
    .filter((s): s is Submission => s !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveBlueprint(rec: BlueprintRecord) {
  await writeJson(`${BLUEPRINTS}${rec.id}.json`, rec);
}

export async function getBlueprint(id: string): Promise<BlueprintRecord | null> {
  if (!isId(id)) return null;
  return readJson<BlueprintRecord>(`${BLUEPRINTS}${id}.json`);
}
