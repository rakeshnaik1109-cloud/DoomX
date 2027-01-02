import { syncGlobalUniversityFaculty } from "./global-universities";
import { syncIndianStemFaculty } from "./india-stem";
import { syncOrcidResearchers } from "./orcid-researchers";
import { syncPhysicsFromOpenSources, type SyncSummary } from "./physics";
import { syncUniversityProfessors } from "./professors";
import { ACADEMIC_FIELDS } from "../physics-taxonomy";

/** Refreshes one field, or all of them, from every source. */
export async function syncMultiFieldFromOpenSources(
  targetField = "ALL"
): Promise<SyncSummary & { fieldsSynced: string[] }> {
  const target = targetField.trim();
  const all = target === "ALL";
  const total: SyncSummary = {
    scientistsAdded: 0,
    vacanciesAdded: 0,
    institutionsAdded: 0,
    source: "inspire-hep+orcid+wikidata+faculty-pages",
  };

  // One source being down must not stop the others.
  const failures: string[] = [];
  const attempt = async (
    name: string,
    run: () => Promise<{ people: number; openings?: number; institutions?: number }>
  ) => {
    const started = Date.now();
    try {
      const r = await run();
      total.scientistsAdded += r.people;
      total.vacanciesAdded += r.openings ?? 0;
      total.institutionsAdded += r.institutions ?? 0;
      console.log(`  ${name}: ${r.people} people, ${r.openings ?? 0} openings (${Math.round((Date.now() - started) / 1000)} s)`);
    } catch (err) {
      failures.push(name);
      console.error(`  ${name} failed:`, err);
    }
  };

  if (all || target === "Physics") {
    await attempt("INSPIRE and Indian physics", async () => {
      const r = await syncPhysicsFromOpenSources();
      return { people: r.scientistsAdded, openings: r.vacanciesAdded, institutions: r.institutionsAdded };
    });
  }
  await attempt("ORCID", async () => {
    const r = await syncOrcidResearchers({ field: all ? undefined : target });
    console.log("  ORCID detail:", r);
    return { people: r.added };
  });
  if (target !== "Physics") {
    await attempt("Indian institutes", async () => ({
      people: (await syncIndianStemFaculty()).professorsAdded,
    }));
    await attempt("Global universities", async () => {
      const r = await syncGlobalUniversityFaculty();
      return { people: r.professorsAdded, institutions: r.institutesScraped };
    });
    await attempt("Wikidata", async () => {
      const r = await syncUniversityProfessors();
      return { people: r.professorsAdded, institutions: r.institutionsAdded };
    });
  }

  if (failures.length && total.scientistsAdded === 0) {
    throw new Error(`No source could be read (${failures.join(", ")}).`);
  }
  return { ...total, fieldsSynced: all ? ACADEMIC_FIELDS.map((f) => f.id) : [target] };
}
