import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// QA Bug 6: this route used to import web-push and the subscription store at
// module level, so even a rejected (401) request paid seconds of cold-start /
// store-init cost. Now the auth check runs first, on imports alone, and the
// heavy modules load lazily only after the caller is authorized.

function configured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
      process.env.VAPID_PRIVATE_KEY &&
      process.env.NOTIFY_SECRET,
  );
}

/** The Frontier booking deep link for a route+date (same pattern the UI uses). */
function bookingUrl(origin: string, destination: string, date: string): string {
  return `https://booking.flyfrontier.com/Flight/InternalSelect?o1=${origin}&d1=${destination}&dd1=${date}&ADT=1&mon=true&promo=`;
}

export async function POST(req: NextRequest) {
  if (!configured()) {
    return NextResponse.json(
      { error: "Push is not configured on the server (missing VAPID or NOTIFY_SECRET env vars)" },
      { status: 500 },
    );
  }
  const secret = req.headers.get("x-notify-secret");
  if (secret !== process.env.NOTIFY_SECRET) {
    return NextResponse.json({ error: "Unauthorized: bad or missing x-notify-secret" }, { status: 401 });
  }

  let body: {
    title?: string;
    body?: string;
    url?: string;
    origin?: string;
    destination?: string;
    date?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  // UX P0-2: a hit notification must land on booking, not the app home. The
  // poller may pass an explicit `url`; when it instead passes the hit's
  // origin/destination/date, build the Frontier booking link here so the
  // contract holds even for older pollers.
  const url =
    body.url ??
    (body.origin && body.destination && body.date
      ? bookingUrl(
          String(body.origin).toUpperCase(),
          String(body.destination).toUpperCase(),
          String(body.date),
        )
      : "/");
  const payload = JSON.stringify({
    title: body.title ?? "GoWild Board",
    body: body.body ?? "",
    url,
  });

  const { setVapidDetails, sendNotification } = await import("web-push");
  const { listSubscriptions, deleteSubscription } = await import("@/lib/pushStore");

  setVapidDetails(
    process.env.VAPID_SUBJECT ?? "mailto:gowild-board@localhost",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );

  const subs = await listSubscriptions();
  let sent = 0;
  let pruned = 0;
  const errors: string[] = [];
  for (const sub of subs) {
    try {
      await sendNotification(sub, payload);
      sent++;
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) {
        await deleteSubscription(sub.endpoint);
        pruned++;
      } else {
        errors.push(`${code ?? "?"}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
  return NextResponse.json({ ok: true, subscriptions: subs.length, sent, pruned, errors });
}
