import { NOTES_DIR } from "./config";
import {
  type QueriedPageCount,
  type QueriedHeading,
  type QueriedRef,
  type QueriedTarget,
} from "../shared/types";
import { formatError, type RouteHandler } from "./lib";
import { getDb } from "./db";
import type { BunFile } from "bun";
import { getNoteFile } from "./typst";

export const miscRoutes: Record<string, RouteHandler> = {
  "GET /api/search/notes": async (req, _server, params) => {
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

  "POST /api/notes/:id/edit": async (_req, _server, params) => {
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
};
