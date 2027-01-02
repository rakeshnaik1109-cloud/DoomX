import zlib from "node:zlib";
import { createRobotsChecker } from "../../src/lib/net/robots";
import { safeFetch } from "../../src/lib/net/safe-fetch";
import { DIRECTORIES, fetchDirectory } from "../../src/lib/ingest/directories";
const urls = `
https://physics.cornell.edu/faculty
https://www.s.u-tokyo.ac.jp/en/people/
https://www.s.u-tokyo.ac.jp/en/people/l/ug-phys/
https://www.phys.s.u-tokyo.ac.jp/en/about/3267/
https://www.ms.u-tokyo.ac.jp/teachers/teachers_e.html
https://www.ms.u-tokyo.ac.jp/english/
https://www.ipmu.jp/en/people/principal-investigators
https://www.math.kyoto-u.ac.jp/en/people/faculty
https://www.math.nagoya-u.ac.jp/en/people/faculty-01.html
https://www.math.nagoya-u.ac.jp/en/people/faculty-03.html
https://www.nii.ac.jp/en/faculty/list/professors
https://www.hiroshima-u.ac.jp/en/adse/staff/quantum-matter
https://www.hiroshima-u.ac.jp/en/adse/staff/informatics-and-data-science
https://www.hiroshima-u.ac.jp/en/adse/staff/applied-chemistry
https://www.ist.osaka-u.ac.jp/english/researcher/
https://www.ist.osaka-u.ac.jp/english/laboratory/
https://educ.titech.ac.jp/phys/eng/faculty/
https://educ.titech.ac.jp/phys/eng/faculty/research_lab/
https://educ.titech.ac.jp/chem/eng/faculty/research_lab/
https://www.ims.ac.jp/en/research/search/index.html
https://www.issp.u-tokyo.ac.jp/maincontents/organization/labs_en.html
https://www.issp.u-tokyo.ac.jp/maincontents/group_en.html
https://isw3.naist.jp/Research/ai-en.html
https://www.naist.jp/en/research/laboratories/
https://mswebs.naist.jp/english/research/
https://www.jaist.ac.jp/english/areas/
https://www.jaist.ac.jp/is/en/faculty/
https://www.chem.sci.kobe-u.ac.jp/en/
https://www.math.kobe-u.ac.jp/en/
https://www.waseda.jp/fsci/en/about/faculty/
https://www.wpi-aimr.tohoku.ac.jp/en/research/researcher/
https://www.wpi-aimr.tohoku.ac.jp/en/people/
https://nanolsi.kanazawa-u.ac.jp/en/research/pi/
https://nanolsi.kanazawa-u.ac.jp/en/about/members/
https://www.ipmu.jp/en/people/full-time-faculty
`.trim().split("\n");
async function main() {
  const robots = createRobotsChecker();
  const ok = async (u: string) => (await robots(u)) === "allowed";
  const queue = [...urls];
  const scout = Array.from({ length: 8 }, async () => {
    for (let u = queue.shift(); u; u = queue.shift()) {
      if (!(await ok(u))) { console.log("FAIL robots " + u); continue; }
      const r = await safeFetch(u, { timeoutMs: 15000, maxBytes: 3_000_000, allowRedirect: ok });
      console.log(`${r.status === 200 ? "PAGE" : "FAIL"} ${r.status} ${u} ${r.body.length} prof=${(r.body.match(/prof|教授/gi) ?? []).length}`);
      if (r.status !== 200) continue;
      const z = zlib.brotliCompressSync(Buffer.from(r.body)).toString("base64");
      for (let i = 0; i < z.length; i += 6000) console.log("Z " + z.slice(i, i + 6000));
    }
  });
  const lists = DIRECTORIES.filter((d) => (d.pages ?? 0) > 20).map(async (d) => {
    let asked = 0;
    const list = await fetchDirectory(d, async (u) => {
      asked++;
      const r = (await ok(u)) ? await safeFetch(u, { timeoutMs: 20000, maxBytes: 4_000_000 }) : null;
      if (r?.status !== 200) console.log("STOP", u, r?.status, r?.error);
      return r?.status === 200 ? r.body : null;
    });
    return `LIST ${asked} pages ${d.url} ${JSON.stringify(list)}`;
  });
  const done = await Promise.all(lists);
  await Promise.all(scout);
  for (const l of done) console.log(l);
}
main();
