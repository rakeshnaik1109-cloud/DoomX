import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, connection } from "next/server";
import { rateLimit, readJsonBody, requireSameOrigin } from "@/lib/api-guard";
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
      secure: process.env.DOOMX_SITE_URL?.startsWith("https://") ?? false,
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
  const denied = requireSameOrigin(request) ?? rateLimit(request, "watchlist", 300, 20_000);
  if (denied) return denied;
  const parsed = await readJsonBody(request);
  if ("response" in parsed) return parsed.response;
  const { body } = parsed;
  await ensureSeeded();
  const { key, isNew } = await resolveSessionKey();

  try {
    const action = String(body.action || "");

    if (action === "bookmark") {
      const itemType = body.itemType === "vacancy" ? "vacancy" : "scientist";
      const itemId = String(body.itemId || "").trim();
      if (!itemId || itemId.length > 300) {
        return NextResponse.json({ error: "Missing itemId" }, { status: 400 });
      }
      const res = toggleBookmark(key, itemType, itemId);
      const data = getWatchlistData(key);
      return attachCookie(NextResponse.json({ ok: true, ...res, data }), key, isNew);
    }

    if (action === "alert") {
      const text = (value: unknown) => String(value || "ALL").slice(0, 120);
      if (getWatchlistData(key).alerts.length >= 50) {
        return NextResponse.json({ error: "You can keep up to 50 alerts." }, { status: 400 });
      }
      const alertId = createSavedAlert(key, {
        label: body.label ? String(body.label).slice(0, 120) : undefined,
        field: text(body.field),
        subfield: text(body.subfield),
        countryCode: text(body.countryCode),
        degreeLevel: text(body.degreeLevel),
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
    console.error("Watchlist change failed:", err);
    return NextResponse.json({ error: "Could not update the watchlist." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const denied = requireSameOrigin(request) ?? rateLimit(request, "watchlist", 300, 20_000);
  if (denied) return denied;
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
