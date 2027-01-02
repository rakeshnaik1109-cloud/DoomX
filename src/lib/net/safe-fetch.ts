import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import type { LookupFunction } from "node:net";
import zlib from "node:zlib";

/**
 * HTTP GET for URLs we did not choose ourselves (lab pages, community links).
 * Refuses private and internal addresses. The address is checked inside the
 * socket's own DNS lookup, on every redirect, so a hostname cannot pass the
 * check and then resolve somewhere else.
 */

export const CRAWLER_USER_AGENT =
  "DoomX-Academia-Monitor/1.0 (+https://github.com/rakeshnaik1109-cloud/DoomX)";

const blocked = new net.BlockList();
for (const [addr, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(addr, prefix, "ipv4");
}
// Only 2000::/3 is public IPv6. Inside it, 6to4, Teredo and documentation
// ranges can embed or stand in for private addresses.
const publicV6 = new net.BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
const blockedV6 = new net.BlockList();
blockedV6.addSubnet("2001::", 32, "ipv6");
blockedV6.addSubnet("2001:db8::", 32, "ipv6");
blockedV6.addSubnet("2002::", 16, "ipv6");

export function isPublicAddress(address: string): boolean {
  const family = net.isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  if (family === 6) {
    return publicV6.check(address, "ipv6") && !blockedV6.check(address, "ipv6");
  }
  return false;
}

/** Cheap syntactic check; the address itself is checked again when connecting. */
export function isPublicHttpUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== "80" && url.port !== "443") return false;
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
  if (net.isIP(host)) return isPublicAddress(host);
  if (!host.includes(".")) return false;
  return !/\.(local|localhost|internal|intranet|lan|home|corp|test|invalid|onion)$/.test(host);
}

const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    const safe = addresses.filter((a) => isPublicAddress(a.address));
    if (safe.length === 0 || safe.length !== addresses.length) {
      return callback(new Error(`Blocked non-public address for ${hostname}`), "", 0);
    }
    if (options.all) return callback(null, safe);
    callback(null, safe[0].address, safe[0].family);
  });
};

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  headers?: Record<string, string>;
  /** Called before following a redirect; return false to stop there. */
  allowRedirect?: (url: string) => boolean | Promise<boolean>;
  /** Tests only: talk to a local server. Never set this from request input. */
  allowPrivateForTests?: boolean;
}

export interface SafeFetchResult {
  /** HTTP status, or 0 when no response was received. */
  status: number;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: string;
  error?: string;
}

function decodeBody(buf: Buffer, contentType: string): string {
  const head = buf.subarray(0, 2048).toString("latin1");
  const charset =
    contentType.match(/charset=["']?([\w-]+)/i)?.[1] ||
    head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ||
    "utf-8";
  try {
    return new TextDecoder(charset).decode(buf);
  } catch {
    return new TextDecoder("utf-8").decode(buf);
  }
}

function requestOnce(
  url: string,
  opts: SafeFetchOptions,
  deadline: number
): Promise<SafeFetchResult> {
  return new Promise((resolve) => {
    const maxBytes = opts.maxBytes ?? 400_000;
    let settled = false;
    const finish = (r: SafeFetchResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(r);
    };
    const fail = (error: string) =>
      finish({ status: 0, url, headers: {}, body: "", error });

    const lib = url.startsWith("https:") ? https : http;
    const req = lib.request(
      url,
      {
        method: "GET",
        lookup: opts.allowPrivateForTests ? undefined : guardedLookup,
        headers: {
          "User-Agent": CRAWLER_USER_AGENT,
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
          "Accept-Encoding": "gzip, deflate, br",
          ...opts.headers,
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400) {
          res.resume();
          req.destroy();
          return finish({ status, url, headers: res.headers, body: "" });
        }
        const encoding = String(res.headers["content-encoding"] || "").toLowerCase();
        const decoder =
          encoding === "gzip" || encoding === "x-gzip"
            ? zlib.createGunzip()
            : encoding === "deflate"
              ? zlib.createInflate()
              : encoding === "br"
                ? zlib.createBrotliDecompress()
                : null;
        const stream: NodeJS.ReadableStream = decoder ? res.pipe(decoder) : res;
        const chunks: Buffer[] = [];
        let size = 0;
        const done = () => {
          const buf = Buffer.concat(chunks).subarray(0, maxBytes);
          finish({
            status,
            url,
            headers: res.headers,
            body: decodeBody(buf, String(res.headers["content-type"] || "")),
          });
        };
        stream.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size >= maxBytes) {
            done();
            req.destroy();
          }
        });
        stream.on("end", done);
        stream.on("error", (e: Error) => fail(e.message));
        res.on("error", (e) => fail(e.message));
        res.on("aborted", () => fail("connection closed early"));
      }
    );
    const timer = setTimeout(() => {
      fail("timeout");
      req.destroy();
    }, Math.max(1, deadline - Date.now()));
    req.on("error", (e) => fail(e.message));
    req.end();
  });
}

export async function safeFetch(
  rawUrl: string,
  opts: SafeFetchOptions = {}
): Promise<SafeFetchResult> {
  const deadline = Date.now() + (opts.timeoutMs ?? 9000);
  const maxRedirects = opts.maxRedirects ?? 4;
  let url = rawUrl;
  for (let hop = 0; ; hop++) {
    if (!opts.allowPrivateForTests && !isPublicHttpUrl(url)) {
      return { status: 0, url, headers: {}, body: "", error: "blocked address" };
    }
    const res = await requestOnce(url, opts, deadline);
    const location = res.headers.location;
    if (!(res.status >= 300 && res.status < 400) || res.status === 304 || !location) {
      return res;
    }
    if (hop >= maxRedirects) return { ...res, status: 0, error: "too many redirects" };
    try {
      url = new URL(location, url).href;
    } catch {
      return { ...res, status: 0, error: "bad redirect" };
    }
    if (opts.allowRedirect && !(await opts.allowRedirect(url))) {
      return { ...res, status: 0, url, error: "redirect not allowed" };
    }
  }
}
