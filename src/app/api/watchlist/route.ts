import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, connection } from "next/server";
import { ensureSeeded } from "@/lib/ingest/physics";
import {
  createSavedAlert,
  deleteSavedAlert,
  getWatchlistData,
  toggleBookmark,
} from "@/lib/queries";

const COOKIE_NAME = "doomx_uid";

async function resolveSessionKey(): Promise<{ key: string; isNew: boolean }> {
  const store = await cookies();
  const existing = store.get(COOKIE_NAME)?.value;
  if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
    return { key: existing, isNew: false };
  }
  return { key: `u_${crypto.randomBytes(12).toString("hex")}`, isNew: true };
}

function attachCookie(res: NextResponse, key: string, isNew: boolean) {
  if (isNew) {
    res.cookies.set(COOKIE_NAME, key, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}

export async function GET() {
  await connection();
  await ensureSeeded();
  const { key, isNew } = await resolveSessionKey();
  const data = getWatchlistData(key);
  return attachCookie(NextResponse.json(data), key, isNew);
}

export async function POST(request: Request) {
  await ensureSeeded();
  const { key, isNew } = await resolveSessionKey();

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || "");

    if (action === "bookmark") {
      const itemType = body.itemType === "vacancy" ? "vacancy" : "scientist";
      const itemId = String(body.itemId || "").trim();
      if (!itemId) {
        return NextResponse.json({ error: "Missing itemId" }, { status: 400 });
      }
      const res = toggleBookmark(key, itemType, itemId);
      const data = getWatchlistData(key);
      return attachCookie(NextResponse.json({ ok: true, ...res, data }), key, isNew);
    }

    if (action === "alert") {
      const alertId = createSavedAlert(key, {
        label: body.label ? String(body.label) : undefined,
        field: body.field ? String(body.field) : "ALL",
        subfield: body.subfield ? String(body.subfield) : "ALL",
        countryCode: body.countryCode ? String(body.countryCode) : "ALL",
        degreeLevel: body.degreeLevel ? String(body.degreeLevel) : "ALL",
      });
      const data = getWatchlistData(key);
      return attachCookie(
        NextResponse.json({ ok: true, alertId, data }, { status: 201 }),
        key,
        isNew
      );
    }

    return NextResponse.json({ error: "Unknown watchlist action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid watchlist request" },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  await ensureSeeded();
  const { key, isNew } = await resolveSessionKey();
  const url = new URL(request.url);
  const alertId = url.searchParams.get("alertId");
  if (!alertId) {
    return NextResponse.json({ error: "Missing alertId" }, { status: 400 });
  }
  deleteSavedAlert(key, alertId);
  const data = getWatchlistData(key);
  return attachCookie(NextResponse.json({ ok: true, data }), key, isNew);
}
