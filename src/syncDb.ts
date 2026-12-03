import { Database } from "bun:sqlite";
import { join, relative, basename } from "node:path";
import { existsSync, readdirSync, watch } from "node:fs";

import { NOTES_DIR } from "./config";
import { runTypstQuery } from "./typst";

interface QueryResult<T> {
  func: string;
  value: T;
  label: string;
}

interface NoteMeta {
  id: string;
  title: string;
  author?: string;
  date?: string;
  lang: string;
  aliases: string[];
  tags: string[];
}

interface Note {
  filePath: string;
  meta: NoteMeta;
}

const prepareSqlStatements = (db: Database) => {
  const upsertNote = db.prepare(`
    INSERT INTO notes (id, file_path, title, author, created_at, updated_at)
    VALUES ($id, $file_path, $title, $author, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    ON CONFLICT(id) DO UPDATE SET
      file_path = excluded.file_path,
      title = excluded.title,
      author = excluded.author,
      updated_at = CURRENT_TIMESTAMP
  `);

  const clearAliases = db.prepare("DELETE FROM note_alias WHERE note_id = ?");
  const insertAlias = db.prepare(
    "INSERT INTO note_alias (note_id, alias) VALUES (?, ?)",
  );

  const clearTags = db.prepare("DELETE FROM note_tag WHERE note_id = ?");
  const insertTag = db.prepare(
    "INSERT INTO note_tag (note_id, tag) VALUES (?, ?)",
  );

  return [upsertNote, clearAliases, insertAlias, clearTags, insertTag] as const;
};

export const syncDb = async (db: Database) => {
  const entries = readdirSync(NOTES_DIR, {
    withFileTypes: true,
    recursive: true,
  });

  const notes: Note[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!entry.name.endsWith(".typ")) continue;
    if (entry.name.startsWith("_")) continue;

    const fullPath = join(entry.parentPath, entry.name);
    const relativePath = relative(NOTES_DIR, fullPath);
    const meta = await runTypstQuery<QueryResult<NoteMeta>>(
      fullPath,
      "query(<note-meta>)",
      false,
    );

    if (meta.length != 1) continue;

    notes.push({
      filePath: relativePath,
      meta: meta[0]!.value,
    });
  }

  const [upsertNote, clearAliases, insertAlias, clearTags, insertTag] =
    prepareSqlStatements(db);

  db.transaction(() => {
    for (const { meta, filePath } of notes) {
      upsertNote.run({
        $id: meta.id,
        $file_path: filePath,
        $title: meta.title,
        $author: meta.author ?? null,
      });

      clearAliases.run(meta.id);
      for (const alias of meta.aliases) insertAlias.run(meta.id, alias);
      clearTags.run(meta.id);
      for (const tag of meta.tags) insertTag.run(meta.id, tag);
    }

    db.run(
      "CREATE TEMP TABLE IF NOT EXISTS _active_note_ids (id TEXT PRIMARY KEY)",
    );
    db.run("DELETE FROM _active_note_ids;");
    const insertActiveNoteId = db.prepare(
      "INSERT INTO _active_note_ids (id) values (?)",
    );
    for (const note of notes) insertActiveNoteId.run(note.meta.id);
    db.run(
      "DELETE FROM notes WHERE id NOT IN (SELECT id FROM _active_note_ids)",
    );
  })();
};

const syncNoteFile = async (db: Database, fullPath: string): Promise<void> => {
  const relativePath = relative(NOTES_DIR, fullPath);
  const filename = basename(fullPath);
  if (!filename.endsWith(".typ")) return;
  if (filename.startsWith("_")) return;

  if (!existsSync(fullPath)) {
    db.prepare("DELETE FROM notes WHERE file_path = ?").run(relativePath);
    return;
  }

  const meta = await runTypstQuery<QueryResult<NoteMeta>>(
    fullPath,
    "query(<note-meta>)",
    false,
  );
  if (meta.length != 1) return;
  const noteMeta = meta[0]!.value;

  const [upsertNote, clearAliases, insertAlias, clearTags, insertTag] =
    prepareSqlStatements(db);

  db.transaction(() => {
    db.prepare("DELETE FROM notes WHERE file_path = ? AND id != ?").run(
      relativePath,
      noteMeta.id,
    );

    upsertNote.run({
      $id: noteMeta.id,
      $file_path: relativePath,
      $title: noteMeta.title,
      $author: noteMeta.author ?? null,
    });

    clearAliases.run(noteMeta.id);
    for (const alias of noteMeta.aliases) insertAlias.run(noteMeta.id, alias);
    clearTags.run(noteMeta.id);
    for (const tag of noteMeta.tags) insertTag.run(noteMeta.id, tag);
  })();
};

export const watchNotesDir = (db: Database) => {
  watch(NOTES_DIR, { recursive: true }, (_eventType, filename) => {
    if (!filename) return;
    if (!filename.endsWith(".typ")) return;
    if (filename.startsWith("_")) return;

    const fullPath = join(NOTES_DIR, filename);
    syncNoteFile(db, fullPath);
  });
};
