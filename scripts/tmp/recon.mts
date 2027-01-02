/* eslint-disable */
import zlib from "node:zlib";
import { safeFetch } from "../../src/lib/net/safe-fetch";
import { createRobotsChecker } from "../../src/lib/net/robots";
// "=" marks a page to take as it is; others are home pages whose people links are followed.
const urls = `
=https://www.s.u-tokyo.ac.jp/en/people/
=https://www.s.u-tokyo.ac.jp/en/people/l/ug-phys/
=https://www.i.u-tokyo.ac.jp/edu/course/cs/members_e.shtml
https://www.ms.u-tokyo.ac.jp/index-e.html
https://www.phys.s.u-tokyo.ac.jp/en/
https://www.issp.u-tokyo.ac.jp/index_en.html
=https://www.issp.u-tokyo.ac.jp/maincontents/organization/labs_en.html
https://www.icrr.u-tokyo.ac.jp/en/
https://www.iis.u-tokyo.ac.jp/en/
https://www.ipmu.jp/en
=https://www.math.kyoto-u.ac.jp/en/people
https://www.kurims.kyoto-u.ac.jp/en/index.html
https://www.kuchem.kyoto-u.ac.jp/en/
https://www.kusastro.kyoto-u.ac.jp/index_e.html
https://www.icems.kyoto-u.ac.jp/en/
https://www.kuicr.kyoto-u.ac.jp/sites/icr/en/
https://www.i.kyoto-u.ac.jp/en/
https://sci.kyoto-u.ac.jp/en
=https://www.sci.kyushu-u.ac.jp/e/about/list.html
https://i2cner.kyushu-u.ac.jp/en/
https://www.math.kyushu-u.ac.jp/eng/
https://www.imi.kyushu-u.ac.jp/eng/
=https://www.phys.tohoku.ac.jp/academic-staff-en/
https://www.math.tohoku.ac.jp/en/
https://www.chem.tohoku.ac.jp/english/
https://www.sci.tohoku.ac.jp/english/
https://www.wpi-aimr.tohoku.ac.jp/en/
https://www.imr.tohoku.ac.jp/en/
https://www.is.tohoku.ac.jp/en/
https://www.phys.nagoya-u.ac.jp/en/
https://www.math.nagoya-u.ac.jp/en/
https://www.chem.nagoya-u.ac.jp/en/
=https://www.itbm.nagoya-u.ac.jp/en/members/
=https://www.oist.jp/research/faculty-members
=https://www.oist.jp/research/research-units
=https://www.nii.ac.jp/en/faculty/list/
https://www.phys.sci.osaka-u.ac.jp/en/
https://www.sci.osaka-u.ac.jp/en/
https://www.chem.sci.osaka-u.ac.jp/
https://www.ist.osaka-u.ac.jp/english/
https://www.fbs.osaka-u.ac.jp/en/
https://www2.sci.hokudai.ac.jp/dept/physics/en
https://www.math.sci.hokudai.ac.jp/en/
https://www.icredd.hokudai.ac.jp/
https://www.ist.hokudai.ac.jp/eng/
=https://educ.titech.ac.jp/phys/eng/faculty/
=https://educ.titech.ac.jp/chem/eng/faculty/
=https://educ.titech.ac.jp/math/eng/faculty/
=https://educ.titech.ac.jp/cs/eng/faculty/
=https://educ.titech.ac.jp/eps/eng/faculty/
=https://educ.titech.ac.jp/mcs/eng/faculty/
=https://educ.titech.ac.jp/bio/eng/faculty/
=https://educ.titech.ac.jp/mat/eng/faculty/
=https://www.keio.ac.jp/en/st/faculty/
=https://www.tus.ac.jp/en/grad/ri/phy.html
=https://www.tus.ac.jp/en/grad/ri/chem.html
=https://www.tus.ac.jp/en/grad/ri/math.html
=https://www.kindai.ac.jp/science-engineering/english/education/teachers/undergraduate/department_science_physics.html
https://www.px.tsukuba.ac.jp/en/
https://www.math.tsukuba.ac.jp/en/
https://www.cs.tsukuba.ac.jp/english/
https://www.chem.tsukuba.ac.jp/en/
https://www.phys.sci.kobe-u.ac.jp/en/
https://www.sci.kobe-u.ac.jp/en/
https://nanolsi.kanazawa-u.ac.jp/en/
https://www.s.chiba-u.ac.jp/en/
https://www.hiroshima-u.ac.jp/en/adse
https://www.naist.jp/en/
https://www.jaist.ac.jp/english/
https://www.waseda.jp/fsci/en/
https://www.sokendai.ac.jp/en/
https://www.ims.ac.jp/en/
https://www.se.ritsumei.ac.jp/en/
https://www.uec.ac.jp/eng/
https://www.phys.ethz.ch/
https://chab.ethz.ch/en/
https://math.ethz.ch/
=https://inf.ethz.ch/people/faculty/faculty.html
https://www.epfl.ch/schools/sb/research/iphys/
https://www.epfl.ch/schools/ic/
https://math.mit.edu/
=https://chemistry.mit.edu/faculty/
=https://biology.mit.edu/faculty-and-research/faculty/
=https://www.eecs.mit.edu/role/faculty/
https://eapsweb.mit.edu/
https://www.physics.ox.ac.uk/
=https://www.cs.ox.ac.uk/people/faculty.html
https://www.maths.ox.ac.uk/
=https://www.chem.ox.ac.uk/people-listing
=https://www.cs.princeton.edu/people/faculty
https://www.math.princeton.edu/
https://chemistry.princeton.edu/
=https://www.cst.cam.ac.uk/people/academic.html
=https://www.ch.cam.ac.uk/staff/academic-senior-staff
https://www.phy.cam.ac.uk/
https://www.dpmms.cam.ac.uk/
=https://www.physics.utoronto.ca/members/
https://www.chemistry.utoronto.ca/
https://www.mathematics.utoronto.ca/
https://web.cs.toronto.edu/
=https://www.physics.nus.edu.sg/staff/faculty/
https://www.comp.nus.edu.sg/
https://chemistry.nus.edu.sg/
https://www.math.nus.edu.sg/
=https://chemistry.stanford.edu/people/faculty
=https://www.cs.stanford.edu/people/faculty
https://mathematics.stanford.edu/
=https://chemistry.berkeley.edu/faculty/chem
=https://physics.berkeley.edu/people/faculty
=https://math.berkeley.edu/people/faculty
=https://chem.yale.edu/people/faculty
=https://math.yale.edu/people/faculty
=https://chem.washington.edu/people/faculty
=https://math.washington.edu/people/faculty
=https://www.cs.washington.edu/people/faculty-members/
=https://chemistry.uchicago.edu/faculty
https://mathematics.uchicago.edu/
https://cs.uchicago.edu/
https://www.imperial.ac.uk/physics/
https://www.ucl.ac.uk/physics-astronomy/
https://phas.ubc.ca/
https://www.chem.ubc.ca/
https://www.math.ubc.ca/
https://www.ph.nat.tum.de/en/ph/
https://www.physik.lmu.de/en/
https://www.physics.illinois.edu/
https://physics.ucsd.edu/
https://www.pa.ucla.edu/
https://lsa.umich.edu/physics
https://www.physics.hku.hk/
https://physics.ust.hk/
https://www.phy.cuhk.edu.hk/
https://physics.snu.ac.kr/en
https://physics.anu.edu.au/
https://www.sydney.edu.au/science/schools/school-of-physics.html
https://www.uva.nl/en/
https://www.physics.leidenuniv.nl/en
https://www.nbi.ku.dk/english/
https://www.fysik.su.se/english
https://www.phys.ens.fr/en
https://www.weizmann.ac.il/physics/
`.trim().split("\n");
const PEOPLE = /\b(faculty|people|staff|professors?|members?|laborator(?:y|ies)|labs|researchers|academics?|our team|principal investigators|persons?|who)\b|教員|研究室/i;
async function main() {
  const check = createRobotsChecker();
  const seen = new Set<string>();
  async function get(u: string) {
    const v = await check(u);
    if (v !== "allowed") return { status: "robots-" + v, url: u, body: "" };
    const r = await safeFetch(u, { timeoutMs: 15000, maxBytes: 3_000_000, allowRedirect: async (x) => (await check(x)) === "allowed" });
    return { status: r.error ? `${r.status} ${r.error}` : String(r.status), url: r.url, body: r.body.replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>|<noscript[\s\S]*?<\/noscript>/gi, "").replace(/ (?:srcset|style|data-(?!link)[\w-]+|sizes|src)=("[^"]*"|'[^']*')/gi, "").replace(/\s+/g, " ") };
  }
  const out = (p: { status: string; url: string; body: string }) => {
    console.log(`PAGE ${p.status} ${p.url} ${p.body.length} prof=${(p.body.match(/prof|教授/gi) ?? []).length}`);
    const z = zlib.brotliCompressSync(Buffer.from(p.body)).toString("base64");
    for (let i = 0; i < z.length; i += 6000) console.log("Z " + z.slice(i, i + 6000));
  };
  const queue = [...urls];
  await Promise.all(Array.from({ length: 14 }, async () => {
    for (let line = queue.shift(); line; line = queue.shift()) {
      const exact = line.startsWith("=");
      const p = await get(line.replace("=", ""));
      if (exact || p.status !== "200") { if (p.status === "200") out(p); else console.log(`FAIL ${p.status} ${p.url}`); continue; }
      const links = new Map<string, string>();
      for (const m of p.body.matchAll(/<a [^>]*?href=["']([^"'#]+)[^>]*>([\s\S]*?)<\/a>/gi)) {
        const text = m[2].replace(/<[^>]+>/g, " ").trim();
        try {
          const x = new URL(m[1], p.url);
          const d = (h: string) => h.split(".").slice(-3).join(".");
          if (d(x.hostname) === d(new URL(p.url).hostname) && /^http/.test(x.protocol) && !/\.(pdf|docx?|jpg|png)$/i.test(x.pathname) && PEOPLE.test(text + " " + x.pathname.split("/").slice(-2).join(" ").replace(/[-_.]/g, " ")) && text.length < 70) links.set(x.href, text);
        } catch {}
      }
      const score = ([u, t]: [string, string]) => (/facult|professor|教員/i.test(t) ? 4 : 0) + (/people|academic|staff|members/i.test(t) ? 3 : 0) + (/laborator|labs|groups/i.test(t) ? 2 : 0) + (/facult|people|staff|member/i.test(u) ? 1 : 0) - (/job|news|for (staff|faculty)|emerit|student|admin|alumni|award|intranet|login/i.test(t + u) ? 5 : 0);
      const best = [...links].sort((a, b) => score(b) - score(a)).slice(0, 4).filter((x) => score(x) > 0);
      console.log(`HOME ${p.url} -> ${best.map((b) => b.join(" «") + "»").join(" | ")}`);
      for (const [u] of best) { if (seen.has(u)) continue; seen.add(u); const q = await get(u); if (q.status === "200") out(q); else console.log(`FAIL ${q.status} ${u}`); await new Promise((r) => setTimeout(r, 400)); }
    }
  }));
  console.log("DONE");
}
main();
