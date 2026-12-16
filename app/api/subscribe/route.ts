import { NextRequest, NextResponse } from "next/server";
import { saveSubscription, storeKind, type PushSubscription } from "@/lib/pushStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let sub: PushSubscription;
  try {
    sub = (await req.json()) as PushSubscription;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
    return NextResponse.json(
      { error: "Body must be a PushSubscription JSON with endpoint and keys" },
      { status: 400 },
    );
  }
  const { store } = await saveSubscription(sub);
  return NextResponse.json({ ok: true, store });
}

export async function GET() {
  return NextResponse.json({ store: storeKind() });
}
