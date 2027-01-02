import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/** Read on first use, not on import, so that tests can point it elsewhere. */
export function getDbPath(): string {
  return process.env.DOOMX_DB_PATH
    ? path.resolve(process.env.DOOMX_DB_PATH)
    : path.join(process.cwd(), "data", "doomx.db");
}

let dbInstance: DatabaseSync | null = null;

function addColumn(db: DatabaseSync, table: string, column: string, ddl: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
  if (cols.some((c) => c.name === column)) return;
  try {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
  } catch (err) {
    // Another process (e.g. a parallel build worker) may have added it first.
    if (!/duplicate column/i.test(String(err))) throw err;
  }
}

/** Brings databases created by earlier versions up to date. Safe to re-run. */
function migrate(db: DatabaseSync) {
  addColumn(db, "scientists", "email_kind", "TEXT NOT NULL DEFAULT 'direct'");
  addColumn(db, "vacancies", "last_seen_at", "TEXT");
  addColumn(db, "vacancies", "closed_at", "TEXT");
  addColumn(db, "vacancies", "closed_reason", "TEXT");
  addColumn(db, "page_snapshots", "last_text", "TEXT");
  addColumn(db, "page_snapshots", "extractor_version", "INTEGER NOT NULL DEFAULT 0");

  const version = db.prepare(`PRAGMA user_version`).get<{ user_version: number }>();
  if ((version?.user_version ?? 0) < 1) {
    // Older versions logged every indexed profile as a "webpage update" and
    // stamped profiles as crawled when they were only imported.
    db.exec(`
      DELETE FROM webpage_updates
        WHERE update_type = 'profile_verified'
          AND id NOT LIKE 'upd_comm%' AND id NOT LIKE 'upd_claim%';
      UPDATE scientists SET last_crawled_at = NULL, last_webpage_update_at = NULL
        WHERE id NOT IN (SELECT scientist_id FROM page_snapshots)
          AND source != 'community';
      PRAGMA user_version = 1;
    `);
  }
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(path.dirname(getDbPath()))) {
    fs.mkdirSync(path.dirname(getDbPath()), { recursive: true });
  }

  const db = new DatabaseSync(getDbPath());
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS institutions (
      id TEXT PRIMARY KEY,
      inspire_id TEXT,
      ror_id TEXT,
      name TEXT NOT NULL,
      short_name TEXT,
      country TEXT NOT NULL,
      country_code TEXT NOT NULL,
      city TEXT,
      website_url TEXT,
      latitude REAL,
      longitude REAL,
      papers_count INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Whom the ORCID import looked at already, and where each search stopped.
    CREATE TABLE IF NOT EXISTS orcid_checked (
      orcid TEXT PRIMARY KEY,
      checked_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS search_progress (
      search TEXT PRIMARY KEY,
      position INTEGER NOT NULL DEFAULT 0,
      finished_at TEXT
    );

    CREATE TABLE IF NOT EXISTS scientists (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT 'Researcher',
      primary_field TEXT NOT NULL DEFAULT 'Physics',
      subfields TEXT NOT NULL DEFAULT '[]',
      arxiv_categories TEXT NOT NULL DEFAULT '[]',
      institution_id TEXT REFERENCES institutions(id) ON DELETE SET NULL,
      institution_name TEXT,
      country TEXT NOT NULL,
      country_code TEXT NOT NULL,
      city TEXT,
      orcid TEXT,
      inspire_id TEXT,
      openalex_id TEXT,
      email TEXT,
      homepage_url TEXT,
      lab_url TEXT,
      research_summary TEXT,
      publications_count INTEGER DEFAULT 0,
      citations_count INTEGER DEFAULT 0,
      last_crawled_at TEXT,
      last_webpage_update_at TEXT,
      webpage_status TEXT NOT NULL DEFAULT 'active',
      content_hash TEXT,
      source TEXT NOT NULL DEFAULT 'inspire-hep',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vacancies (
      id TEXT PRIMARY KEY,
      scientist_id TEXT REFERENCES scientists(id) ON DELETE SET NULL,
      scientist_name TEXT,
      institution_id TEXT REFERENCES institutions(id) ON DELETE SET NULL,
      institution_name TEXT,
      title TEXT NOT NULL,
      degree_level TEXT NOT NULL,
      field TEXT NOT NULL DEFAULT 'Physics',
      subfield TEXT NOT NULL,
      country TEXT NOT NULL,
      country_code TEXT NOT NULL,
      city TEXT,
      region TEXT,
      description TEXT NOT NULL,
      funding_info TEXT,
      deadline TEXT,
      apply_url TEXT,
      source_url TEXT,
      contact_email TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      source TEXT NOT NULL DEFAULT 'inspire-hep',
      detected_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS webpage_updates (
      id TEXT PRIMARY KEY,
      scientist_id TEXT NOT NULL REFERENCES scientists(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      update_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      detected_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS page_snapshots (
      scientist_id TEXT PRIMARY KEY REFERENCES scientists(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      etag TEXT,
      last_modified TEXT,
      content_hash TEXT,
      last_title TEXT,
      last_text_excerpt TEXT,
      discovered_links TEXT NOT NULL DEFAULT '[]',
      last_status_code INTEGER,
      last_checked_at TEXT,
      last_changed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sync_runs (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      status TEXT NOT NULL,
      scientists_added INTEGER DEFAULT 0,
      vacancies_added INTEGER DEFAULT 0,
      institutions_added INTEGER DEFAULT 0,
      notes TEXT,
      started_at TEXT NOT NULL,
      finished_at TEXT
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY,
      session_key TEXT NOT NULL,
      item_type TEXT NOT NULL,
      item_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(session_key, item_type, item_id)
    );

    CREATE TABLE IF NOT EXISTS saved_alerts (
      id TEXT PRIMARY KEY,
      session_key TEXT NOT NULL,
      label TEXT NOT NULL,
      field TEXT NOT NULL DEFAULT 'ALL',
      subfield TEXT NOT NULL DEFAULT 'ALL',
      country_code TEXT NOT NULL DEFAULT 'ALL',
      degree_level TEXT NOT NULL DEFAULT 'ALL',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS moderation_queue (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      scientist_id TEXT,
      payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      reviewed_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_moderation_status ON moderation_queue(status);
    CREATE INDEX IF NOT EXISTS idx_scientists_crawled ON scientists(last_crawled_at);
    CREATE INDEX IF NOT EXISTS idx_scientists_country ON scientists(country_code);
    CREATE INDEX IF NOT EXISTS idx_scientists_field ON scientists(primary_field);
    CREATE INDEX IF NOT EXISTS idx_scientists_institution ON scientists(institution_id);
    CREATE INDEX IF NOT EXISTS idx_vacancies_degree ON vacancies(degree_level);
    CREATE INDEX IF NOT EXISTS idx_vacancies_field ON vacancies(field);
    CREATE INDEX IF NOT EXISTS idx_vacancies_country ON vacancies(country_code);
    CREATE INDEX IF NOT EXISTS idx_vacancies_scientist ON vacancies(scientist_id);
    CREATE INDEX IF NOT EXISTS idx_vacancies_status ON vacancies(status);
    CREATE INDEX IF NOT EXISTS idx_updates_scientist ON webpage_updates(scientist_id);
    CREATE INDEX IF NOT EXISTS idx_bookmarks_session ON bookmarks(session_key);
    CREATE INDEX IF NOT EXISTS idx_alerts_session ON saved_alerts(session_key);
  `);

  migrate(db);
  dbInstance = db;
  return db;
}

/** Runs `fn` atomically; rolls back if it throws. Do not await inside `fn`. */
export function inTransaction<T>(fn: () => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

/** Folds the write-ahead log into the main file so it can be copied or cached. */
export function checkpointAndCloseDb() {
  if (!dbInstance) return;
  dbInstance.exec("PRAGMA wal_checkpoint(TRUNCATE);");
  dbInstance.close();
  dbInstance = null;
}


/** Folder holding the committed faculty snapshots used when a site is down. */
export function getSnapshotDir(): string {
  return process.env.DOOMX_SNAPSHOT_DIR
    ? path.resolve(process.env.DOOMX_SNAPSHOT_DIR)
    : path.join(process.cwd(), "data");
}
