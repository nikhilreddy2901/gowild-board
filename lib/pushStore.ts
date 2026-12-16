import { createHash } from "crypto";

/** Structural copy of the browser/web-push PushSubscription shape. */
export interface PushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
}

/**
 * Push subscription storage (single-user app).
 *
 * Primary: Vercel Blob — one blob per subscription at
 * `subs/<sha256(endpoint)>.json`, listed on notify. Requires
 * BLOB_READ_WRITE_TOKEN (auto-provisioned when a Blob store is connected
 * to the project).
 *
 * Fallbacks, in order:
 *  1. PUSH_SUBSCRIPTION_JSON env var holding a single subscription JSON
 *     (read-only; set manually in Vercel env if Blob is unavailable).
 *  2. In-memory map (works only within one warm server instance — used for
 *     local dev; documented as non-durable).
 */

// Cap the @vercel/blob SDK's retry storm (default is 10 retries with
// exponential backoff — see watchStore.ts / QA Bug 1) and bound blob calls.
if (process.env.VERCEL_BLOB_RETRIES === undefined) {
  process.env.VERCEL_BLOB_RETRIES = "2";
}
const BLOB_TIMEOUT_MS = 10000;

type Sub = PushSubscription;

const memory = new Map<string, Sub>();

function idFor(endpoint: string): string {
  return createHash("sha256").update(endpoint).digest("hex").slice(0, 32);
}

function blobEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export async function saveSubscription(sub: Sub): Promise<{ store: string }> {
  if (blobEnabled()) {
    const { put } = await import("@vercel/blob");
    await put(`subs/${idFor(sub.endpoint)}.json`, JSON.stringify(sub), {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      abortSignal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
    });
    return { store: "vercel-blob" };
  }
  memory.set(sub.endpoint, sub);
  return { store: "memory (non-durable fallback — connect a Vercel Blob store)" };
}

export async function listSubscriptions(): Promise<Sub[]> {
  const subs: Sub[] = [];
  if (blobEnabled()) {
    try {
      const { list } = await import("@vercel/blob");
      const { blobs } = await list({
        prefix: "subs/",
        abortSignal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
      });
      const fetched = await Promise.all(
        blobs.map(async (b) => {
          try {
            const res = await fetch(b.url, { cache: "no-store" });
            if (res.ok) return (await res.json()) as Sub;
          } catch {
            /* skip unreadable blob */
          }
          return null;
        }),
      );
      for (const s of fetched) if (s) subs.push(s);
    } catch {
      /* fall through to other stores */
    }
  }
  if (process.env.PUSH_SUBSCRIPTION_JSON) {
    try {
      subs.push(JSON.parse(process.env.PUSH_SUBSCRIPTION_JSON) as Sub);
    } catch {
      /* ignore malformed env */
    }
  }
  for (const s of memory.values()) subs.push(s);
  // de-dupe by endpoint
  const seen = new Set<string>();
  return subs.filter((s) => {
    if (!s?.endpoint || seen.has(s.endpoint)) return false;
    seen.add(s.endpoint);
    return true;
  });
}

export async function deleteSubscription(endpoint: string): Promise<void> {
  memory.delete(endpoint);
  if (blobEnabled()) {
    try {
      const { del, list } = await import("@vercel/blob");
      const { blobs } = await list({
        prefix: `subs/${idFor(endpoint)}`,
        abortSignal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
      });
      if (blobs.length)
        await del(blobs.map((b) => b.url), {
          abortSignal: AbortSignal.timeout(BLOB_TIMEOUT_MS),
        });
    } catch {
      /* best effort */
    }
  }
}

export function storeKind(): string {
  if (blobEnabled()) return "vercel-blob";
  if (process.env.PUSH_SUBSCRIPTION_JSON) return "env-var (single subscription)";
  return "memory (non-durable)";
}
