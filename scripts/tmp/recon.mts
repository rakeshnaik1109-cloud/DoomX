/* eslint-disable */
import { safeFetch, CRAWLER_USER_AGENT } from "../../src/lib/net/safe-fetch";
import { createRobotsChecker } from "../../src/lib/net/robots";
import { fetchJson } from "../../src/lib/net/json-api";
const urls = `
https://www.s.u-tokyo.ac.jp/en/people/
https://www.s.u-tokyo.ac.jp/en/people/l/ug-phys/
https://www.s.u-tokyo.ac.jp/en/people/api.php
https://www.phys.s.u-tokyo.ac.jp/en/lab_list/
https://www.i.u-tokyo.ac.jp/edu/course/cs/members_e.shtml
https://www.ms.u-tokyo.ac.jp/teacher_e/index.html
https://www.ipmu.jp/en/people
https://www.math.kyoto-u.ac.jp/en/people
https://www.kurims.kyoto-u.ac.jp/en/list.html
https://www.yukawa.kyoto-u.ac.jp/en/people
https://www.scphys.kyoto-u.ac.jp/en/
https://www.sci.kyushu-u.ac.jp/e/about/list.html
https://www.phys.tohoku.ac.jp/academic-staff-en/
https://www.math.tohoku.ac.jp/english/people/index.html
https://www.phys.nagoya-u.ac.jp/en/
https://www.math.nagoya-u.ac.jp/en/people/faculty.html
https://www.chem.nagoya-u.ac.jp/en/
https://www.itbm.nagoya-u.ac.jp/en/members/
https://www.oist.jp/research/faculty-members
https://www.oist.jp/research/research-units
https://www.nii.ac.jp/en/faculty/
https://www.nii.ac.jp/en/faculty/list/
https://www.phys.sci.osaka-u.ac.jp/en/index.html
https://www.chem.sci.osaka-u.ac.jp/en/
https://www.math.sci.osaka-u.ac.jp/eng/staff/
https://www.sci.hokudai.ac.jp/en/
https://educ.titech.ac.jp/phys/eng/faculty/
https://educ.titech.ac.jp/chem/eng/faculty/
https://educ.titech.ac.jp/math/eng/faculty/
https://educ.titech.ac.jp/cs/eng/faculty/
https://isw3.naist.jp/Research/index-en.html
https://www.phys.keio.ac.jp/en/
https://www.st.keio.ac.jp/en/tprofile/
https://www.kindai.ac.jp/science-engineering/english/education/teachers/undergraduate/department_science_physics.html
https://www.tus.ac.jp/en/grad/ri/phy.html
https://www.phys.ethz.ch/the-department/people.html
https://chab.ethz.ch/en/the-department/people/professors.html
https://math.ethz.ch/people/faculty.html
https://inf.ethz.ch/people/faculty/faculty.html
https://physics.mit.edu/faculty/
https://math.mit.edu/directory/faculty.html
https://chemistry.mit.edu/faculty/
https://biology.mit.edu/faculty-and-research/faculty/
https://www.eecs.mit.edu/role/faculty/
https://www.physics.ox.ac.uk/our-people
https://www.chem.ox.ac.uk/people
https://www.cs.ox.ac.uk/people/faculty.html
https://www.maths.ox.ac.uk/people/faculty
https://phy.princeton.edu/people/faculty
https://www.math.princeton.edu/people/faculty
https://chemistry.princeton.edu/faculty/
https://www.cs.princeton.edu/people/faculty
https://www.cst.cam.ac.uk/people/directory/faculty
https://www.ch.cam.ac.uk/staff/academic
https://www.physics.utoronto.ca/members/
https://www.chemistry.utoronto.ca/people/directories/all-faculty
https://www.physics.nus.edu.sg/faculty/
https://www.comp.nus.edu.sg/cs/people/faculty/
https://chemistry.stanford.edu/people/faculty
https://mathematics.stanford.edu/people/faculty
https://www.cs.stanford.edu/people/faculty
https://chemistry.harvard.edu/people/faculty
https://www.math.harvard.edu/people/?filter=faculty
https://chemistry.berkeley.edu/faculty/chem
https://math.berkeley.edu/people/faculty
https://physics.berkeley.edu/people/faculty
https://chem.yale.edu/people/faculty
https://math.yale.edu/people/faculty
https://chem.washington.edu/people/faculty
https://www.cs.washington.edu/people/faculty-members/
https://math.washington.edu/people/faculty
https://chemistry.uchicago.edu/faculty
https://mathematics.uchicago.edu/people/faculty/
https://www.ph.nat.tum.de/en/ph/people/professors/
https://www.imperial.ac.uk/physics/about/people/academic-staff/
https://www.columbia.edu/cu/physics/
https://www.physics.columbia.edu/content/faculty
https://www.physics.ubc.ca/people/faculty
https://phas.ubc.ca/faculty
https://physics.unimelb.edu.au/about/people
`.trim().split("\n");
async function main() {
  const J = "https://pub.orcid.org/v3.0/expanded-search/?rows=0&q=";
  for (const u of ["University of Tokyo", "Kyoto University", "Hokkaido University", "Massachusetts Institute of Technology"]) {
    for (const extra of ["", " AND professor", " AND text:professor", " AND keyword:*", " AND (physics OR chemistry OR mathematics OR biology)"]) {
      const r = await fetchJson<any>(J + encodeURIComponent(`affiliation-org-name:"${u}"${extra}`));
      console.log("ORCID", u, extra, r?.["num-found"]);
    }
  }
  const check = createRobotsChecker();
  const queue = [...urls];
  await Promise.all(Array.from({ length: 10 }, async () => {
    for (let u = queue.shift(); u; u = queue.shift()) {
      const verdict = await check(u);
      if (verdict !== "allowed") { console.log(`\n=== ${u} ROBOTS ${verdict}`); continue; }
      const r: any = await safeFetch(u, { timeoutMs: 15000, maxBytes: 4_000_000 });
      const h: string = (r.body ?? "").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/gi, "").replace(/\s+/g, " ");
      const body = h.slice(Math.max(0, h.search(/<body/i)));
      const hits = [...body.matchAll(/professor|教授/gi)].map((m) => m.index!);
      const links = [...body.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, "").trim()]).filter(([a, b]) => /facult|people|staff|member|professor/i.test(a + b)).slice(0, 8).map((x) => x.join(" «") + "»");
      const mid = hits[Math.floor(hits.length / 2)] ?? 0;
      console.log(`\n=== ${u} ${r.status ?? r.error} final=${r.url ?? ""} len=${h.length} prof=${hits.length} mail=${(body.match(/mailto:/g) ?? []).length}\n` + (hits.length > 4 ? "SAMPLE " + body.slice(Math.max(0, mid - 500), mid + 350) : "LINKS " + links.join(" | ")));
    }
  }));
}
main();
