import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import zlib from "node:zlib";
import { isPathAllowed, parseRobots } from "../src/lib/net/robots";
import { isPublicAddress, isPublicHttpUrl, safeFetch } from "../src/lib/net/safe-fetch";

describe("address checks", () => {
  for (const a of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0",
    "::1", "::", "fe80::1", "fc00::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::7f00:1", "2002:7f00:1::", "nonsense"]) {
    it(`blocks ${a}`, () => assert.equal(isPublicAddress(a), false));
  }
  for (const a of ["8.8.8.8", "2606:4700::1111"]) it(`allows ${a}`, () => assert.equal(isPublicAddress(a), true));

  for (const u of ["http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://localhost/",
    "http://db.internal/", "http://x.edu:8080/", "file:///etc/passwd", "javascript:alert(1)", "http://u:p@x.edu/", "http://intranet/"]) {
    it(`refuses ${u}`, () => assert.equal(isPublicHttpUrl(u), false));
  }
  it("accepts a lab page", () => assert.equal(isPublicHttpUrl("https://physics.iisc.ac.in/~x"), true));
});

describe("safeFetch", () => {
  let server: http.Server;
  let base: string;
  before(async () => {
    server = http.createServer((req, res) => {
      if (req.url === "/gzip") {
        res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" });
        res.end(zlib.gzipSync("<p>zipped</p>"));
      } else if (req.url === "/latin1") {
        res.writeHead(200, { "content-type": "text/html; charset=iso-8859-1" });
        res.end(Buffer.from("M\xfcnchen", "latin1"));
      } else if (req.url === "/sjis") {
        res.writeHead(200, { "content-type": "text/html" });
        res.end(Buffer.concat([Buffer.from('<meta charset="shift_jis">'), Buffer.from([0x8f, 0x57])]));
      } else if (req.url === "/big") {
        res.writeHead(200, { "content-type": "text/html" });
        res.end("x".repeat(500_000));
      } else if (req.url === "/loop") {
        res.writeHead(302, { location: "/loop" }).end();
      } else if (req.url === "/hop") {
        res.writeHead(302, { location: "gzip" }).end();
      } else if (req.url === "/hang") {
        // never answers
      } else res.writeHead(404).end();
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  after(() => {
    server.closeAllConnections();
    server.close();
  });
  const local = { allowPrivateForTests: true };

  it("never contacts a private address", async () => {
    const res = await safeFetch(`${base}/gzip`);
    assert.deepEqual([res.status, res.error], [0, "blocked address"]);
  });
  it("follows redirects and unpacks gzip", async () => {
    const res = await safeFetch(`${base}/hop`, local);
    assert.deepEqual([res.status, res.body, res.url], [200, "<p>zipped</p>", `${base}/gzip`]);
  });
  it("decodes other character sets", async () => {
    assert.equal((await safeFetch(`${base}/latin1`, local)).body, "München");
    assert.match((await safeFetch(`${base}/sjis`, local)).body, /集/);
  });
  it("stops at the size limit", async () => {
    assert.equal((await safeFetch(`${base}/big`, { ...local, maxBytes: 1000 })).body.length, 1000);
  });
  it("gives up on loops and on silent servers", async () => {
    assert.equal((await safeFetch(`${base}/loop`, local)).error, "too many redirects");
    assert.equal((await safeFetch(`${base}/hang`, { ...local, timeoutMs: 150 })).error, "timeout");
  });
  it("lets the caller veto a redirect", async () => {
    assert.equal((await safeFetch(`${base}/hop`, { ...local, allowRedirect: () => false })).status, 0);
  });
});

describe("robots.txt", () => {
  const ok = (txt: string, p: string) => isPathAllowed(parseRobots(txt), p);
  it("uses the longest match and lets Allow win", () => {
    const txt = "User-agent: *\nDisallow: /people/\nAllow: /people/public/";
    assert.equal(ok(txt, "/people/x"), false);
    assert.equal(ok(txt, "/people/public/x"), true);
    assert.equal(ok(txt, "/other"), true);
  });
  it("supports wildcards and end anchors", () => {
    const txt = "User-agent: *\nDisallow: /*.php$\nDisallow: /a*/private";
    assert.equal(ok(txt, "/x/y.php"), false);
    assert.equal(ok(txt, "/x/y.php?z"), true);
    assert.equal(ok(txt, "/abc/private/1"), false);
  });
  it("prefers the group that names us, and reads shared groups", () => {
    const txt = "User-agent: a\nUser-agent: DoomX-Academia-Monitor\nDisallow: /x\n\nUser-agent: *\nDisallow: /";
    assert.equal(ok(txt, "/y"), true);
    assert.equal(ok(txt, "/x"), false);
  });
  it("treats an empty Disallow as no limit", () => assert.equal(ok("User-agent: *\nDisallow:", "/x"), true));
});
