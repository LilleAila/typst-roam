import { type RouteHandler } from "./lib";
import { getDb } from "./db";
import { getNoteFile } from "./typst";
import type { Note } from "../shared/types";

export const miscRoutes: Record<string, RouteHandler> = {
  "GET /api/notes/recent": async (_req, _server, _params) => {
    const db = getDb();
    const results = db
      .query(
        `
          WITH
            unique_tags AS (SELECT DISTINCT note_id, tag FROM note_tag ORDER BY tag)
          SELECT
            n.id,
            n.title,
            n.file_path,
            COALESCE(
              json_group_array(nt.tag) FILTER (WHERE nt.tag IS NOT NULL),
              '[]'
            ) AS tags
          FROM notes n
          LEFT JOIN unique_tags nt ON nt.note_id = n.id
          GROUP BY n.id
          ORDER BY n.updated_at DESC
          LIMIT 50
        `,
      )
      .all() as {
      tags: string;
      id: string;
      title: string;
      file_path: string;
    }[];

    const notes = results.map(({ tags, ...note }) => ({
      ...note,
      tags: JSON.parse(tags),
    })) as Note[];

    return Response.json(notes);
  },

  "GET /api/notes/orphans": async (_req, _server, _params) => {
    const db = getDb();
    const results = db
      .query(
        `
          WITH
            unique_tags AS (SELECT DISTINCT note_id, tag FROM note_tag ORDER BY tag)
          SELECT
            n.id,
            n.title,
            n.file_path,
            COALESCE(
              json_group_array(nt.tag) FILTER (WHERE nt.tag IS NOT NULL),
              '[]'
            ) AS tags
          FROM notes n
          LEFT JOIN unique_tags nt ON nt.note_id = n.id
          WHERE NOT EXISTS (
            SELECT 1
            FROM note_link nl
            WHERE nl.to_note_id = n.id
               OR nl.from_note_id = n.id
          )
          GROUP BY n.id
          ORDER BY n.updated_at DESC
        `,
      )
      .all() as {
      tags: string;
      id: string;
      title: string;
      file_path: string;
    }[];

    const notes = results.map(({ tags, ...note }) => ({
      ...note,
      tags: JSON.parse(tags),
    })) as Note[];

    return Response.json(notes);
  },

  "GET /api/search/notes": async (req, _server, _params) => {
    const url = new URL(req.url);

    const query = url.searchParams.get("q") ?? "";

    const db = getDb();
    const results = db
      .query(
        `
          WITH
            unique_tags AS (SELECT DISTINCT note_id, tag FROM note_tag ORDER BY tag)
          SELECT
            n.id,
            n.title,
            n.file_path,
            COALESCE(
              json_group_array(nt.tag) FILTER (WHERE nt.tag IS NOT NULL),
              '[]'
            ) AS tags
          FROM notes n
          LEFT JOIN unique_tags nt ON nt.note_id = n.id
          WHERE
            n.title LIKE '%' || $q || '%' COLLATE NOCASE
            OR EXISTS (
              SELECT 1
              FROM note_alias na
              WHERE na.note_id = n.id
              AND na.alias LIKE '%' || $q || '%' COLLATE NOCASE
            )
          GROUP BY n.id
          ORDER BY n.updated_at DESC
          LIMIT 50
      `,
      )
      .all({
        $q: query,
      }) as {
      tags: string;
      id: string;
      title: string;
      file_path: string;
    }[];

    const notes = results.map(({ tags, ...note }) => ({
      ...note,
      tags: JSON.parse(tags),
    })) as Note[];

    return Response.json(notes);
  },

  "POST /api/note/:id/edit": async (_req, _server, params) => {
    const { id } = params;
    if (!id) return new Response("Missing note ID", { status: 400 });

    const file = await getNoteFile(id);
    if (!file) return new Response(`Note not found: ${id}`, { status: 404 });

    // FIXME: don't hard-code zsh
    // const nvim = Bun.which("nvim");
    const proc = Bun.spawn(
      [
        "ghostty",
        "-e",
        // "zsh",
        // "-lc",
        // `nvim ${JSON.stringify(file.filePath)}; zsh`,
        "nvim",
        file.filePath,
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
            t.id,
            t.note_id,
            t.state,
            t.priority,
            t.deadline,
            t.body,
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

  "GET /api/tags/:id/notes": async (_req, _server, params) => {
    const { id } = params;
    if (!id) return new Response("Missing note ID", { status: 400 });

    const db = getDb();
    const results = db
      .query(
        `
          WITH
            unique_tags AS (SELECT DISTINCT note_id, tag FROM note_tag ORDER BY tag)
          SELECT
            n.id,
            n.title,
            n.file_path,
            COALESCE(
              json_group_array(nt.tag) FILTER (WHERE nt.tag IS NOT NULL),
              '[]'
            ) AS tags
          FROM notes n
          LEFT JOIN unique_tags nt ON nt.note_id = n.id
          WHERE EXISTS (SELECT 1 FROM note_tag WHERE note_tag.note_id = n.id AND note_tag.tag = ?)
          GROUP BY n.id
          ORDER BY n.updated_at DESC
          LIMIT 50
        `,
      )
      .all(id) as {
      tags: string;
      id: string;
      title: string;
      file_path: string;
    }[];

    const notes = results.map(({ tags, ...note }) => ({
      ...note,
      tags: JSON.parse(tags),
    })) as Note[];

    return Response.json(notes);
  },
};
