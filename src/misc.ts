import { type RouteHandler } from "./lib";
import { getDb } from "./db";
import { getNoteFile } from "./typst";

export const miscRoutes: Record<string, RouteHandler> = {
  "GET /api/notes/recent": async (_req, _server, _params) => {
    const db = getDb();
    const results = db
      .query(
        `
          SELECT id, title, file_path
          FROM notes
          ORDER BY updated_at DESC
          LIMIT 50
        `,
      )
      .all();

    return Response.json(results);
  },

  "GET /api/notes/orphans": async (_req, _server, _params) => {
    const db = getDb();
    const results = db
      .query(
        `
          SELECT n.id, n.title, n.file_path
          FROM notes n
          WHERE NOT EXISTS (
            SELECT 1
            FROM note_link nl
            WHERE nl.to_note_id = n.id
               OR nl.from_note_id = n.id
          )
          ORDER BY updated_at DESC
        `,
      )
      .all();

    return Response.json(results);
  },

  "GET /api/search/notes": async (req, _server, _params) => {
    const url = new URL(req.url);

    const query = url.searchParams.get("q") ?? "";

    const db = getDb();
    const results = db
      .query(
        `
        SELECT id, title, file_path
        FROM notes
        WHERE title LIKE '%' || $q || '%' COLLATE NOCASE
        ORDER BY updated_at DESC
        LIMIT 50
      `,
      )
      .all({
        $q: query,
      });

    return Response.json(results);
  },

  "POST /api/note/:id/edit": async (_req, _server, params) => {
    const { id } = params;
    if (!id) return new Response("Missing note ID", { status: 400 });

    const file = await getNoteFile(id);
    if (!file) return new Response(`Note not found: ${id}`, { status: 404 });

    // FIXME: don't hard-code zsh
    const proc = Bun.spawn(
      [
        "ghostty",
        "-e",
        "zsh",
        "-lc",
        `nvim ${JSON.stringify(file.filePath)}; zsh`,
      ],
      {
        detached: true,
        stdio: ["ignore", "ignore", "ignore"],
      },
    );
    proc.unref();

    return new Response(null, { status: 204 });
  },

  "GET /api/todos": async (_req, _server, _params) => {
    const db = getDb();
    const results = db
      .query(
        `
          SELECT
            t.id AS id,
            t.note_id AS note_id,
            t.state AS state,
            t.body AS body,
            n.title AS note_title
          FROM todos t
          JOIN notes n ON n.id = t.note_id
        `,
      )
      .all();
    return Response.json(results);
  },

  "GET /api/tags": async (_req, _server, _params) => {
    const db = getDb();
    const results = db
      .query(
        `
          SELECT
            tag,
            COUNT(*) AS note_count
          FROM note_tag
          GROUP BY tag
          ORDER BY note_count DESC, tag ASC
        `,
      )
      .all();
    return Response.json(results);
  },
};
