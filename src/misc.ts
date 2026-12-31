import { type RouteHandler } from "./lib";
import { getDb } from "./db";
import { getNoteFile } from "./typst";
import type { Note } from "../shared/types";

type RawNote = Note & { tags: string };

type ParsedNote<A extends RawNote> = Omit<A, "tags"> & { tags: string[] };
const parseNote = <A extends RawNote>({ tags, ...note }: A): ParsedNote<A> => ({
  ...note,
  tags: JSON.parse(tags),
});

export const miscRoutes: Record<string, RouteHandler> = {
  "GET /api/notes/recent": async (_req, _server, _params) => {
    const db = getDb();
    const results = db
      .query(
        `
          SELECT
            n.id,
            n.title,
            n.file_path,
            n.date,
            COALESCE(
              json_group_array(nt.tag) FILTER (WHERE nt.tag IS NOT NULL),
              '[]'
            ) AS tags
          FROM notes n
          LEFT JOIN note_tag nt ON nt.note_id = n.id
          GROUP BY n.id
          ORDER BY n.updated_at DESC
          LIMIT 50
        `,
      )
      .all() as RawNote[];

    const notes = results.map(parseNote) as Note[];

    return Response.json(notes);
  },

  "GET /api/notes/daily": async (req, _server, _params) => {
    const url = new URL(req.url);

    const yParam = url.searchParams.get("y");
    const mParam = url.searchParams.get("m");
    if (!yParam || !mParam)
      return new Response("Invalid query parameters", { status: 400 });

    const y = Number(yParam);
    const m = Number(mParam);
    if (!Number.isInteger(y) || !Number.isInteger(m))
      return new Response("Invalid query parameters", { status: 400 });
    if (m < 1 || m > 12)
      return new Response("Invalid month value", { status: 400 });
    if (y < 0 || y > 9999)
      return new Response("Invalid year value", { status: 400 });

    const a = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-01`;
    const nextYear = m === 12 ? y + 1 : y;
    const nextMonth = m === 12 ? 1 : m + 1;
    const b = `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}-01`;

    const db = getDb();
    const results = db
      .query(
        `
          SELECT
            n.id,
            n.title,
            n.file_path,
            n.date,
            COALESCE(
              json_group_array(nt.tag) FILTER (WHERE nt.tag IS NOT NULL),
              '[]'
            ) AS tags
          FROM notes n
          LEFT JOIN note_tag nt ON nt.note_id = n.id
          WHERE
            n.date IS NOT NULL
            AND daily = 1
            AND n.date >= $a
            AND n.date < $b
          GROUP BY n.id
          ORDER BY n.date DESC, n.created_at ASC
        `,
      )
      .all({ $a: a, $b: b }) as RawNote[];

    console.log(results);

    const notesWithTags = results.map(parseNote) as Note[];
    const notesByDate: Record<string, Note[]> = {};

    for (const note of notesWithTags) {
      if (note.date == null) continue;
      (notesByDate[note.date] ??= []).push(note);
    }

    return Response.json(notesByDate);
  },

  "GET /api/notes/orphans": async (_req, _server, _params) => {
    const db = getDb();
    const results = db
      .query(
        `
          SELECT
            n.id,
            n.title,
            n.file_path,
            n.date,
            COALESCE(
              json_group_array(nt.tag) FILTER (WHERE nt.tag IS NOT NULL),
              '[]'
            ) AS tags
          FROM notes n
          LEFT JOIN note_tag nt ON nt.note_id = n.id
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
      .all() as RawNote[];

    const notes = results.map(parseNote) as Note[];

    return Response.json(notes);
  },

  "GET /api/search/notes": async (req, _server, _params) => {
    const url = new URL(req.url);

    const query = url.searchParams.get("q") ?? "";

    const db = getDb();
    const results = db
      .query(
        `
          SELECT
            n.id,
            n.title,
            n.file_path,
            n.date,
            COALESCE(
              json_group_array(nt.tag) FILTER (WHERE nt.tag IS NOT NULL),
              '[]'
            ) AS tags
          FROM notes n
          LEFT JOIN note_tag nt ON nt.note_id = n.id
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
      }) as RawNote[];

    const notes = results.map(parseNote) as Note[];

    return Response.json(notes);
  },

  "POST /api/note/:id/edit": async (_req, _server, params) => {
    const { id } = params;
    if (!id) return new Response("Missing note ID", { status: 400 });

    const file = await getNoteFile(id);
    if (!file) return new Response(`Note not found: ${id}`, { status: 404 });

    // FIXME: don't hard-code zsh and nvim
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
          SELECT
            n.id,
            n.title,
            n.file_path,
            n.date,
            COALESCE(
              json_group_array(nt.tag) FILTER (WHERE nt.tag IS NOT NULL),
              '[]'
            ) AS tags
          FROM notes n
          LEFT JOIN note_tag nt ON nt.note_id = n.id
          WHERE EXISTS (SELECT 1 FROM note_tag WHERE note_tag.note_id = n.id AND note_tag.tag = ?)
          GROUP BY n.id
          ORDER BY n.updated_at DESC
          LIMIT 50
        `,
      )
      .all(id) as RawNote[];

    const notes = results.map(parseNote) as Note[];

    return Response.json(notes);
  },

  "GET /api/graph": async (req, _server, _params) => {
    const db = getDb();
    const nodes = (
      db
        .query(
          `
            SELECT
              n.id,
              n.title,
              n.file_path,
              n.date,
              COALESCE(
                json_group_array(nt.tag) FILTER (WHERE nt.tag IS NOT NULL),
                '[]'
              ) AS tags,
              (SELECT COUNT(*) FROM note_link nl_in WHERE nl_in.to_note_id = n.id) AS backlinkCount
            FROM notes n
            LEFT JOIN note_tag nt ON nt.note_id = n.id
            GROUP BY n.id
          `,
        )
        .all() as (RawNote & { backlinkCount: number })[]
    ).map(parseNote) as unknown as Note & { backlinkCount: number }[];

    const links = db
      .query(
        `
      SELECT
        id,
        from_note_id AS source,
        to_note_id AS target,
        link_label AS label
      FROM note_link;
    `,
      )
      .all() as {
      id: string;
      from_note_id: string;
      to_note_id: string;
      link_label: string;
    }[];

    return Response.json({ nodes, links });
  },
};
