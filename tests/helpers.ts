import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Call before importing anything that opens the database. */
export function setupTempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "doomx-test-"));
  process.env.DOOMX_DB_PATH = path.join(dir, "test.db");
  process.on("exit", () => fs.rmSync(dir, { recursive: true, force: true }));
}

type Db = ReturnType<typeof import("../src/lib/db").getDb>;

export function addScientist(
  db: Db,
  id: string,
  fields: Partial<Record<string, string | null>> = {}
) {
  const row: Record<string, string | null> = {
    id,
    name: "Ada Example",
    primary_field: "Physics",
    subfields: '["Optics, Photonics & Lasers"]',
    country: "India",
    country_code: "IN",
    source: "india-dept-directory",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...(fields as Record<string, string | null>),
  };
  const cols = Object.keys(row);
  db.prepare(
    `INSERT INTO scientists (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`
  ).run(...Object.values(row));
}
