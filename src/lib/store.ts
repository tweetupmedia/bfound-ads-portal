import { get, list, put } from "@vercel/blob";
import type { IntakeData } from "./intake";

export interface Submission {
  id: string;
  createdAt: string;
  status: "new" | "in_review" | "blueprint_ready" | "launched";
  data: IntakeData;
}

const PREFIX = "intakes/";
// Fallback for local development without a Blob store.
const g = globalThis as unknown as { __bfoundIntakes?: Submission[] };
const memory: Submission[] = (g.__bfoundIntakes ??= []);

const hasBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

export async function saveSubmission(data: IntakeData): Promise<Submission> {
  const sub: Submission = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    status: "new",
    data,
  };
  if (hasBlob()) {
    await put(`${PREFIX}${sub.createdAt.slice(0, 10)}/${sub.id}.json`, JSON.stringify(sub), {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
    });
  } else {
    memory.unshift(sub);
  }
  return sub;
}

export async function listSubmissions(): Promise<Submission[]> {
  if (!hasBlob()) return memory;
  const { blobs } = await list({ prefix: PREFIX, limit: 200 });
  const subs = await Promise.all(
    blobs.map(async (b) => {
      const r = await get(b.pathname, { access: "private", useCache: false });
      if (!r || r.statusCode !== 200) return null;
      return (await new Response(r.stream).json()) as Submission;
    }),
  );
  return subs
    .filter((s): s is Submission => s !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
