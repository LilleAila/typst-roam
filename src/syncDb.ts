import { Database } from "bun:sqlite";
import { join, relative, basename } from "node:path";
import { existsSync, readdirSync, watch } from "node:fs";

import { NOTES_DIR } from "./config";
import { runTypstQuery, TypstCompileError } from "./typst";
import { getDb } from "./db";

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
  daily: boolean;
  aliases: string[];
  tags: string[];
}

interface NoteLink {
  func: "link";
  dest: string;
  body: {
    func: "text";
    text: string;
  };
}

type TodoState = "TODO" | "WIP" | "DONE";
type TodoPriority = "Low" | "Medium" | "High";

interface QueriedTodo {
  state: TodoState;
  priority: TodoPriority;
  deadline: string;
  body: string;
}

type TypstContent =
  | string
  | null
  | undefined
  | TypstContent[]
  | {
      func?: string;
      text?: string;
      body?: TypstContent;
      child?: TypstContent;
      children?: TypstContent[];
    };

function extractTypstText(node: TypstContent): string {
  if (node == null) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(extractTypstText).join("");

  switch (node.func) {
    case "text":
      return node.text ?? "";
    case "space":
      return " ";
    case "linebreak":
      return "\n";
    case "parbreak":
      return "\n\n";
    case "sequence":
      return (node.children ?? []).map(extractTypstText).join("");
    default: {
      // Handles wrappers like `strong`, `emph`, `box`, `link`, etc.
      if (node.body !== undefined) return extractTypstText(node.body);
      if (node.child !== undefined) return extractTypstText(node.child);
      if (Array.isArray(node.children)) {
        return node.children.map(extractTypstText).join("");
      }
      return node.text ?? "";
    }
  }
}

const prepareSqlStatements = (db: Database) => {
  const upsertNote = db.prepare(`
    INSERT INTO notes (id, file_path, title, author, date, daily, created_at, updated_at)
    VALUES ($id, $file_path, $title, $author, $date, $daily, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    ON CONFLICT(id) DO UPDATE SET
      file_path = excluded.file_path,
      title = excluded.title,
      author = excluded.author,
      date = excluded.date,
      daily = excluded.daily,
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

  const clearLinks = db.prepare("DELETE FROM note_link WHERE from_note_id = ?");
  const insertLink = db.prepare(
    `
      INSERT INTO note_link (from_note_id, to_note_id, link_label)
      SELECT $from_note_id, $to_note_id, $link_label
      WHERE EXISTS (
        SELECT 1 FROM notes WHERE id = $to_note_id
      )
    `,
  );

  const clearTodos = db.prepare("DELETE FROM todos WHERE note_id = ?");
  const insertTodo = db.prepare(`
    INSERT INTO todos (note_id, state, priority, deadline, body)
    VALUES ($note_id, $state, $priority, $deadline, $body)
  `);

  return [
    upsertNote,
    clearAliases,
    insertAlias,
    clearTags,
    insertTag,
    clearLinks,
    insertLink,
    clearTodos,
    insertTodo,
  ] as const;
};

const syncNoteFile = async (fullPath: string): Promise<void> => {
  const db = getDb();
  const relativePath = relative(NOTES_DIR, fullPath);
  const filename = basename(fullPath);
  if (!filename.endsWith(".typ")) return;
  if (filename.startsWith("_")) return;

  if (!existsSync(fullPath)) {
    db.prepare("DELETE FROM notes WHERE file_path = ?").run(relativePath);
    return;
  }

  let meta, rawLinks, todos;
  try {
    [meta, rawLinks, todos] = await Promise.all([
      runTypstQuery<QueryResult<NoteMeta>>(
        fullPath,
        "query(<note-meta>)",
        false,
      ),
      runTypstQuery<NoteLink>(
        fullPath,
        `query(link).filter(it => type(it.dest) == str and it.dest.starts-with("typst-note://"))`,
        false,
      ),
      runTypstQuery<QueryResult<QueriedTodo>>(fullPath, `query(<todo>)`, false),
    ]);
  } catch (err) {
    if (err instanceof TypstCompileError) {
      return;
    }
    throw err;
  }
  if (meta.length != 1) return;
  const noteMeta = meta[0]!.value;

  const links = rawLinks.map((l) => ({
    dest: l.dest.replace("typst-note://", ""),
    body: extractTypstText(l.body).trim(),
  }));

  const [
    upsertNote,
    clearAliases,
    insertAlias,
    clearTags,
    insertTag,
    clearLinks,
    insertLink,
    clearTodos,
    insertTodo,
  ] = prepareSqlStatements(db);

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
      $date: noteMeta.date ?? null,
      $daily: noteMeta.daily,
    });

    clearAliases.run(noteMeta.id);
    for (const alias of noteMeta.aliases ?? [])
      insertAlias.run(noteMeta.id, alias);
    clearTags.run(noteMeta.id);
    for (const tag of noteMeta.tags ?? []) insertTag.run(noteMeta.id, tag);

    clearLinks.run(noteMeta.id);
    for (const link of links ?? [])
      insertLink.run({
        $from_note_id: noteMeta.id,
        $to_note_id: link.dest,
        $link_label: link.body,
      });

    clearTodos.run(noteMeta.id);
    for (const todo of todos ?? [])
      insertTodo.run({
        $note_id: noteMeta.id,
        $state: todo.value.state,
        $priority: todo.value.priority,
        $deadline: todo.value.deadline,
        $body: todo.value.body,
      });
  })();
};

export const syncDb = async () => {
  const entries = readdirSync(NOTES_DIR, {
    withFileTypes: true,
    recursive: true,
  });

  console.log("Starting full DB sync...");

  for (let i = 0; i < 2; ++i) {
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!entry.name.endsWith(".typ")) continue;
      if (entry.name.startsWith("_")) continue;

      const fullPath = join(entry.parentPath, entry.name);
      await syncNoteFile(fullPath);
    }
  }

  console.log("Finished full DB sync");
};

export const watchNotesDir = () => {
  watch(NOTES_DIR, { recursive: true }, async (_eventType, filename) => {
    if (!filename) return;
    if (!filename.endsWith(".typ")) return;
    if (filename.startsWith("_")) return;

    const fullPath = join(NOTES_DIR, filename);
    await syncNoteFile(fullPath);
  });
};
