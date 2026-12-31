import { Database } from "bun:sqlite";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  file_path TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  author TEXT,
  date TEXT,
  daily INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS note_alias (
  note_id TEXT NOT NULL,
  alias TEXT NOT NULL,
  PRIMARY KEY (note_id, alias),
  FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS note_tag (
  note_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  PRIMARY KEY (note_id, tag),
  FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS note_link (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_note_id TEXT NOT NULL,
  to_note_id TEXT,
  link_label TEXT,
  FOREIGN KEY (from_note_id) REFERENCES notes(id) ON DELETE CASCADE,
  FOREIGN KEY (to_note_id) REFERENCES notes(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS todos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  note_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('TODO', 'WIP', 'DONE')),
  priority TEXT NOT NULL CHECK(priority IN ('Low', 'Medium', 'High')),
  deadline TEXT,
  body TEXT NOT NULL,
  FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_note_link_from ON note_link(from_note_id);
CREATE INDEX IF NOT EXISTS idx_note_link_to ON note_link(to_note_id);
CREATE INDEX IF NOT EXISTS idx_note_alias_alias ON note_alias(alias);
CREATE INDEX IF NOT EXISTS idx_note_tag_tag ON note_tag(tag);
CREATE INDEX IF NOT EXISTS idx_note_daily_date ON notes(daily, date DESC, created_at ASC);
`;

let db: Database | null = null;

export const initDb = (dbPath: string): Database => {
  if (db) return db;
  db = new Database(dbPath, { create: true });

  db.run("PRAGMA foreign_keys = ON;");
  db.run("PRAGMA journal_mode = WAL;");
  db.transaction(() => {
    db!.run(SCHEMA_SQL);
  })();

  return db;
};

export const getDb = (): Database => {
  if (!db) throw new Error("Database not initialized");
  return db;
};

export const closeDb = () => {
  if (db) {
    db.close();
    db = null;
  }
};
