import { NextRequest, NextResponse } from "next/server";
import {
  DEFAULT_DEPART_AFTER,
  DEFAULT_NONSTOP_ONLY,
  deleteWatch,
  listWatches,
  saveWatch,
  watchStoreKind,
} from "@/lib/watchStore";
import { isValidDateString, todayInChicago } from "@/lib/dates";
import { isMetro } from "@/lib/airports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const CODE = /^[A-Z]{3}$/;

/** List all watches. Read by the UI and by Muse's external fare poller. */
export async function GET() {
  const watches = await listWatches();
  return NextResponse.json({ watches, store: watchStoreKind() });
}

/**
 * Create a watch: { origin, destination, date, maxPrice,
 *                   nonstopOnly?, departAfter? }.
 * nonstopOnly defaults to true and departAfter to 510 (8:30 AM) — his
 * standing rules — when the caller doesn't say otherwise.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const b = body as Record<string, unknown>;
  const origin = String(b.origin ?? "").toUpperCase();
  const destination = String(b.destination ?? "").toUpperCase();
  // Optional metro extension: origin/destination stay real airport codes
  // (the metro's primary member); the metro code rides alongside.
  const originMetro =
    typeof b.originMetro === "string" && isMetro(b.originMetro.toUpperCase())
      ? b.originMetro.toUpperCase()
      : undefined;
  const destinationMetro =
    typeof b.destinationMetro === "string" && isMetro(b.destinationMetro.toUpperCase())
      ? b.destinationMetro.toUpperCase()
      : undefined;
  const date = String(b.date ?? "");
  const maxPrice = Number(b.maxPrice);
  const nonstopOnly =
    b.nonstopOnly === undefined ? DEFAULT_NONSTOP_ONLY : Boolean(b.nonstopOnly);
  const departAfter =
    b.departAfter === undefined
      ? DEFAULT_DEPART_AFTER
      : b.departAfter === null
        ? null
        : Number(b.departAfter);
  if (
    !CODE.test(origin) ||
    !CODE.test(destination) ||
    !isValidDateString(date) ||
    !Number.isFinite(maxPrice) ||
    maxPrice <= 0 ||
    maxPrice > 10000 ||
    (departAfter !== null &&
      (!Number.isFinite(departAfter) || departAfter < 0 || departAfter > 1439))
  ) {
    return NextResponse.json(
      {
        error:
          "Expected { origin: XXX, destination: YYY, date: YYYY-MM-DD (a real date), maxPrice: number, nonstopOnly?: boolean, departAfter?: minutes-after-midnight | null }",
      },
      { status: 400 },
    );
  }
  if (date < todayInChicago()) {
    return NextResponse.json(
      { error: "That date is in the past — a watch needs today or a future date." },
      { status: 400 },
    );
  }
  try {
    const watch = await saveWatch({
      origin,
      destination,
      ...(originMetro ? { originMetro } : {}),
      ...(destinationMetro ? { destinationMetro } : {}),
      date,
      maxPrice,
      nonstopOnly,
      departAfter,
    });
    return NextResponse.json({ watch, store: watchStoreKind() }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Couldn't save the watch — storage didn't respond. Try again." },
      { status: 502 },
    );
  }
}

/** Delete a watch: DELETE /api/watches?id=<id> */
export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!id) {
    return NextResponse.json({ error: "Expected ?id=<watch id>" }, { status: 400 });
  }
  const removed = await deleteWatch(id);
  return NextResponse.json({ deleted: removed });
}
