import fs from "node:fs";
import zlib from "node:zlib";
import { syncGlobalUniversityFaculty } from "../../src/lib/ingest/global-universities";
import { safeFetch } from "../../src/lib/net/safe-fetch";
import { createRobotsChecker } from "../../src/lib/net/robots";
const dump = (label: string, text: string) => {
  console.log(label);
  const z = zlib.brotliCompressSync(Buffer.from(text)).toString("base64");
  for (let i = 0; i < z.length; i += 6000) console.log("Z " + z.slice(i, i + 6000));
};
async function main() {
  const t = Date.now();
  console.log("GLOBAL", await syncGlobalUniversityFaculty(), Date.now() - t);
  const url = "https://www.phys.s.u-tokyo.ac.jp/faculty_members/?lang=en";
  const allowed = await createRobotsChecker()(url);
  const r = allowed === "allowed" ? await safeFetch(url, { timeoutMs: 20000, maxBytes: 3_000_000 }) : null;
  dump(`PAGE ${r?.status ?? allowed} ${url}`, r?.body ?? "");
  dump("SNAPSHOT", fs.readFileSync("data/global-faculty-snapshot.json", "utf8"));
}
main();
