import crypto from "node:crypto";
import { NextResponse } from "next/server";

const json = (error: string, status: number, headers?: Record<string, string>) =>
  NextResponse.json({ ok: false, error }, { status, headers });

/**
 * Guards actions only the site owner may take. Set DOOMX_ADMIN_TOKEN and send
 * it as `Authorization: Bearer <token>`. Without a token configured, these
 * actions work in local development only.
 */
export function requireAdmin(request: Request): NextResponse | null {
  const expected = process.env.DOOMX_ADMIN_TOKEN;
  if (!expected) {
    return process.env.NODE_ENV === "development"
      ? null
      : json("This action is turned off: DOOMX_ADMIN_TOKEN is not set.", 403);
  }
  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const hash = (s: string) => crypto.createHash("sha256").update(s).digest();
  return crypto.timingSafeEqual(hash(given), hash(expected))
    ? null
    : json("Not authorised.", 401);
}

const hits = new Map<string, number[]>();

/**
 * Per-visitor limit, held in memory. Behind a proxy the address comes from a
 * header the visitor could forge, so a total limit applies as well.
 */
export function rateLimit(
  request: Request,
  bucket: string,
  perVisitor: number,
  total: number,
  windowMs = 3600_000
): NextResponse | null {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").pop()?.trim();
  const visitor = forwarded || request.headers.get("x-real-ip") || "direct";
  const now = Date.now();
  if (hits.size > 10_000) hits.clear();
  const used = (key: string) => (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  const mine = used(`${bucket}|${visitor}`);
  const all = used(`${bucket}|*`);
  if (mine.length >= perVisitor || all.length >= total) {
    return json("Too many requests. Please try again later.", 429, {
      "Retry-After": String(Math.ceil(windowMs / 1000)),
    });
  }
  hits.set(`${bucket}|${visitor}`, [...mine, now]);
  hits.set(`${bucket}|*`, [...all, now]);
  return null;
}

/** Browsers always send Origin with cross-site POSTs; refuse those. */
export function requireSameOrigin(request: Request): NextResponse | null {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  try {
    if (new URL(origin).host === host) return null;
  } catch {
    // fall through
  }
  return json("Cross-site requests are not accepted.", 403);
}

export async function readJsonBody(
  request: Request,
  maxBytes = 32_000
): Promise<{ body: Record<string, unknown> } | { response: NextResponse }> {
  if (Number(request.headers.get("content-length") || 0) > maxBytes) {
    return { response: json("The request is too large.", 413) };
  }
  const text = await request.text();
  if (text.length > maxBytes) return { response: json("The request is too large.", 413) };
  if (!text.trim()) return { body: {} };
  try {
    const body: unknown = JSON.parse(text);
    if (body && typeof body === "object" && !Array.isArray(body)) {
      return { body: body as Record<string, unknown> };
    }
  } catch {
    // fall through
  }
  return { response: json("The request body is not valid JSON.", 400) };
}
