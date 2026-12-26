import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "doomx.db");

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec(`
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

    CREATE INDEX IF NOT EXISTS idx_scientists_country ON scientists(country_code);
    CREATE INDEX IF NOT EXISTS idx_scientists_field ON scientists(primary_field);
    CREATE INDEX IF NOT EXISTS idx_scientists_institution ON scientists(institution_id);
    CREATE INDEX IF NOT EXISTS idx_vacancies_degree ON vacancies(degree_level);
    CREATE INDEX IF NOT EXISTS idx_vacancies_country ON vacancies(country_code);
    CREATE INDEX IF NOT EXISTS idx_vacancies_scientist ON vacancies(scientist_id);
    CREATE INDEX IF NOT EXISTS idx_vacancies_status ON vacancies(status);
    CREATE INDEX IF NOT EXISTS idx_updates_scientist ON webpage_updates(scientist_id);
  `);

  dbInstance = db;
  return db;
}

export function getDbPath(): string {
  return DB_PATH;
}
