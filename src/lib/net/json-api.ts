const USER_AGENT = "DoomX-Academia/0.3 (+https://github.com/rakeshnaik1109-cloud/DoomX)";

/** INSPIRE allows 15 requests in 5 seconds and ORCID 12 a second per address. */
const MIN_GAP_MS: Record<string, number> = { "inspirehep.net": 350, "pub.orcid.org": 110 };
const nextSlot = new Map<string, number>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitForTurn(host: string) {
  const gap = MIN_GAP_MS[host];
  if (!gap) return;
  const at = Math.max(Date.now(), nextSlot.get(host) ?? 0);
  nextSlot.set(host, at + gap);
  await sleep(at - Date.now());
}

/**
 * Reads JSON from one of the open academic services (fixed addresses only;
 * pages found on the web go through safeFetch). Null when it is unavailable.
 */
export async function fetchJson<T>(
  url: string,
  timeoutMs = 12_000,
  doFetch: typeof fetch = fetch
): Promise<T | null> {
  const host = new URL(url).host;
  for (let attempt = 0; attempt < 3; attempt++) {
    await waitForTurn(host);
    try {
      const res = await doFetch(url, {
        signal: AbortSignal.timeout(timeoutMs),
        headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      });
      if (res.ok) return (await res.json()) as T;
      if (res.status !== 429 && res.status < 500) return null;
      const wait = Number(res.headers.get("retry-after")) || 2 * (attempt + 1);
      if (attempt < 2) await sleep(Math.min(wait, 15) * 1000);
    } catch {
      // Network trouble or a timeout: try once more, then give up.
      if (attempt >= 1) return null;
    }
  }
  return null;
}
