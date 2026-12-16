import { createHash, randomUUID } from "crypto";

/**
 * Fare watch storage (single-user app).
 *
 * A watch = one route + one date + a max GoWild price + his standing rules
 * (nonstop only, depart after a time of day). Muse's external poller reads
 * GET /api/watches and POSTs to /api/notify when a fare at or under maxPrice
 * appears; this store is just persistence + CRUD.
 *
 * Primary: Vercel Blob — one blob per watch at `watches/<id>.json`
 * (same store as push subscriptions, different prefix). No index file, no
 * read-modify-write: create is a single direct `put`, delete is a single
 * `del` of the known URL. Fallback: in-memory map (local dev, non-durable).
 *
 * QA Bug 1 (watch create took 100–200s): the @vercel/blob client's request
 * layer retries up to 10 times by default with exponential backoff whenever
 * the Blob API returns a transient error, so one `put` during a Blob API
 * hiccup burned minutes in backoff. Fix: cap the SDK retries (it reads
 * VERCEL_BLOB_RETRIES from the env at call time) and bound every call with
 * an abort timeout, so a write either lands in ~a second or fails fast and
 * the UI can show a retryable error.
 */
if (process.env.VERCEL_BLOB_RETRIES === undefined) {
  process.env.VERCEL_BLOB_RETRIES = "2";
}

const WRITE_TIMEOUT_MS = 10000;

export interface Watch {
  id: string;
  origin: string;
  destination: string;
  /**
   * Metro extension (backward-compatible): when set, origin/destination
   * hold the metro's primary (first) member airport and these fields
   * hold the metro code (see METROS in lib/airports). Checkers expand
   * the metro to all member airports; readers that don't know the
   * fields simply check the primary airport — nothing breaks.
   */
  originMetro?: string;
  destinationMetro?: string;
  date: string; // YYYY-MM-DD
  maxPrice: number;
  /** Only buzz for nonstop flights. Defaults to true for older records. */
  nonstopOnly: boolean;
  /** Minutes after midnight; only buzz for departures at/after this. Null = any time. Defaults to 510 (8:30 AM). */
  departAfter: number | null;
  createdAt: string; // ISO
}

export const DEFAULT_NONSTOP_ONLY = true;
export const DEFAULT_DEPART_AFTER = 510; // 8:30 AM — his standing rule

const memory = new Map<string, Watch>();
/** Blob URLs learned from put/list results, so delete needs no list call. */
const urlById = new Map<string, string>();

function blobEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export function newWatchId(): string {
  return randomUUID();
}

export function watchStoreKind(): string {
  return blobEnabled() ? "vercel-blob" : "memory (non-durable)";
}

/** Fill in rule fields for records written before they existed. */
function normalize(raw: Watch): Watch {
  return {
    ...raw,
    nonstopOnly: typeof raw.nonstopOnly === "boolean" ? raw.nonstopOnly : DEFAULT_NONSTOP_ONLY,
    departAfter:
      raw.departAfter === null || typeof raw.departAfter === "number"
        ? raw.departAfter
        : DEFAULT_DEPART_AFTER,
  };
}

export async function saveWatch(
  input: Omit<Watch, "id" | "createdAt">,
): Promise<Watch> {
  const watch: Watch = {
    ...input,
    id: newWatchId(),
    createdAt: new Date().toISOString(),
  };
  if (blobEnabled()) {
    const { put } = await import("@vercel/blob");
    const res = await put(`watches/${watch.id}.json`, JSON.stringify(watch), {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      abortSignal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
    });
    urlById.set(watch.id, res.url);
  } else {
    memory.set(watch.id, watch);
  }
  return watch;
}

export async function listWatches(): Promise<Watch[]> {
  const watches: Watch[] = [];
  if (blobEnabled()) {
    try {
      const { list } = await import("@vercel/blob");
      const { blobs } = await list({
        prefix: "watches/",
        abortSignal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
      });
      // Fetch all watch blobs in parallel (was sequential — QA Bug 1 notes).
      const fetched = await Promise.all(
        blobs.map(async (b) => {
          urlById.set(b.pathname.replace(/^watches\//, "").replace(/\.json$/, ""), b.url);
          try {
            const res = await fetch(b.url, { cache: "no-store" });
            if (res.ok) return (await res.json()) as Watch;
          } catch {
            /* skip unreadable blob */
          }
          return null;
        }),
      );
      for (const w of fetched) if (w) watches.push(normalize(w));
    } catch {
      /* fall through to memory */
    }
  }
  for (const w of memory.values()) watches.push(normalize(w));
  const seen = new Set<string>();
  return watches
    .filter((w) => {
      if (!w?.id || seen.has(w.id)) return false;
      seen.add(w.id);
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

export async function deleteWatch(id: string): Promise<boolean> {
  const had = memory.delete(id);
  if (blobEnabled()) {
    try {
      const { del, list } = await import("@vercel/blob");
      const known = urlById.get(id);
      if (known) {
        await del(known, { abortSignal: AbortSignal.timeout(WRITE_TIMEOUT_MS) });
        urlById.delete(id);
        return true;
      }
      const { blobs } = await list({
        prefix: `watches/${id}`,
        abortSignal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
      });
      if (blobs.length) {
        await del(blobs.map((b) => b.url), {
          abortSignal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
        });
        return true;
      }
    } catch {
      /* best effort */
    }
  }
  return had;
}

/** Stable short hash, kept for parity with pushStore helpers. */
export function hashId(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}
