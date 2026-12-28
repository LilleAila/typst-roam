import { join, resolve } from "node:path";
import { NodeCompiler } from "@myriaddreamin/typst-ts-node-compiler";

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

export class TypstCompileError extends Error {
  readonly result: string;
  readonly status: number;

  constructor(result: string, status = 422) {
    super("Typst compilation failed");
    this.name = "TypstCompileError";
    this.result = result;
    this.status = status;
  }
}

const extractTypstErrorText = (err: unknown): string => {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err == "string"
        ? err
        : String(err);

  const lines = raw
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => !/^\s*at\s+/.test(line));

  const cleaned = lines.join("\n").trim();
  return cleaned || "Typst compilation failed";
};

export const compiler = NodeCompiler.create({
  workspace: NOTES_DIR,
});

export const validNoteId = /^[a-zA-Z0-9]+$/;

export const runTypstQuery = async <T>(
  filePath: string,
  expression: string,
  isPreview: boolean,
): Promise<T[]> => {
  const env = { ...process.env };
  delete env.SOURCE_DATE_EPOCH;

  const proc = Bun.spawn(
    [
      "typst",
      "eval",
      expression,
      "--in",
      filePath,
      "--input",
      `preview=${isPreview ? "1" : "0"}`,
    ],
    { env, stdout: "pipe", stderr: "pipe" },
  );

  const [exitCode, stdout, stderr] = await Promise.all([
    proc.exited,
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);

  if (exitCode != 0) {
    throw new TypstCompileError(stderr.trim() || "Typst query failed");
  }

  return JSON.parse(stdout) as T[];
};

interface NoteFileResult {
  file: BunFile;
  filePath: string;
}

export const getNoteFile = async (
  id: string,
): Promise<NoteFileResult | null> => {
  if (!validNoteId.test(id)) return null;

  const db = getDb();
  const result = db
    .query(`SELECT file_path FROM notes WHERE id = ?`)
    .get(id) as { file_path: string } | null;
  if (!result?.file_path) return null;

  const notesDir = resolve(NOTES_DIR);
  const filePath = resolve(notesDir, result.file_path);
  if (!filePath.startsWith(`${notesDir}`)) return null;

  const file = Bun.file(filePath);
  if (!(await file.exists())) return null;

  return { file, filePath };
};

// Query to get all link targets
const TARGETS_QUERY = `
  query(selector.or(heading, figure, math.equation, table))
    .filter(el => el.at("label", default: none) != none)
    .map(el => {
      let loc = el.location()
      let pos = if loc != none { loc.position() } else { none }
      let lbl = el.at("label", default: none)
      (
        label: str(lbl),
        page: if pos != none { pos.page } else { none },
        x: if pos != none { pos.x.pt() } else { none },
        y: if pos != none { pos.y.pt() } else { none },
      )
    })
`;

// Get all local links in the document
// TODO: check if this also works for citations
const REFS_QUERY = `
  query(ref).map(el => {
    let loc = el.location()
    let pos = if loc != none { loc.position() } else { none }
    (
      kind: "ref",
      target: (
        type: "label",
        label: str(el.target),
      ),
      fromPage: if pos != none { pos.page } else { none },
      fromX: if pos != none { pos.x.pt() } else { none },
      fromY: if pos != none { pos.y.pt() } else { none },
    )
  })
`;

const HEADINGS_QUERY = `
  let extract-text(it) = {
    if type(it) == str { it }
    else if it.has("text") { it.text }
    else if it.has("body") { extract-text(it.body) }
    else if it.has("child") { extract-text(it.child) }
    else if it.has("children") { it.children.map(extract-text).join("") }
    else { repr(it) }
  }

  query(heading).map(h => {
    let loc = h.location()
    let pos = if loc != none { loc.position() } else { none }
    let lbl = h.at("label", default: none)
    (
      level: h.level,
      title: extract-text(h.body).trim(),
      label: if lbl != none { str(lbl) } else { none },
      page: if pos != none { pos.page } else { none },
      x: if pos != none { pos.x.pt() } else { none },
      y: if pos != none { pos.y.pt() } else { none },
    )
  })
`;

export const typstRoutes: Record<string, RouteHandler> = {
  "GET /api/note/:id": async (req, _server, params) => {
    const db = getDb();

    const previewFlag = new URL(req.url).searchParams.get("preview");
    const preview = previewFlag ? previewFlag.trim() == "true" : false;

    const id = params.id ?? "";
    const note = await getNoteFile(id);
    if (!note) return new Response(`Note not found: ${id}`, { status: 404 });
    const { file, filePath } = note;
    const stat = await file.stat();

    let targets, refs, pages, headings;
    try {
      [targets, refs, pages, headings] = await Promise.all([
        runTypstQuery<QueriedTarget>(filePath, TARGETS_QUERY, preview),
        runTypstQuery<QueriedRef>(filePath, REFS_QUERY, preview),
        runTypstQuery<QueriedPageCount>(
          filePath,
          "query(<page-count>)",
          preview,
        ),
        runTypstQuery<QueriedHeading>(filePath, HEADINGS_QUERY, preview),
      ]);
    } catch (err) {
      if (err instanceof TypstCompileError) {
        return new Response(err.result, { status: err.status });
      }
      return new Response("Compile failed", { status: 500 });
    }

    if (pages.length < 1)
      return new Response("Invalid document metadata", { status: 500 });
    const pageCount = pages[0]!.value;

    const links = db
      .query(
        `
          SELECT
            nl.id AS link_id,
            nl.link_label AS link_label,
            tn.id AS note_id,
            tn.title AS note_title
          FROM note_link nl
          JOIN notes fn
          ON fn.id = nl.from_note_id
          JOIN notes tn
          ON tn.id = nl.to_note_id
          WHERE nl.from_note_id = ?
        `,
      )
      .all(id);

    const backlinks = db
      .query(
        `
          SELECT
            nl.id AS link_id,
            nl.link_label AS link_label,
            fn.id AS note_id,
            fn.title AS note_title
          FROM note_link nl
          JOIN notes fn
          ON fn.id = nl.from_note_id
          JOIN notes tn
          ON tn.id = nl.to_note_id
          WHERE nl.to_note_id = ?
        `,
      )
      .all(id);

    const tags = db
      .query<{ tag: string }, string>(
        "SELECT tag FROM note_tag WHERE note_id = ?",
      )
      .all(id)
      .map((t) => t.tag);

    return Response.json({
      id,
      vectorUrl: `/api/note/${encodeURIComponent(id)}/vector?preview=${preview}`,
      pdfUrl: `/api/note/${encodeURIComponent(id)}/pdf`,
      size: stat?.size ?? 0,
      mtimeMs: stat?.mtimeMs ?? 0,
      birthtimeMs: stat?.birthtimeMs ?? 0,
      targets,
      refs,
      pageCount,
      headings,
      links,
      backlinks,
      tags,
    });
  },

  "GET /api/note/:id/vector": async (req, _server, params) => {
    const url = new URL(req.url);
    const previewFlag = url.searchParams.get("preview");
    const preview = previewFlag ? previewFlag.trim() == "true" : false;
    const colorScheme = url.searchParams.get("colorScheme") ?? "default";

    const id = params.id ?? "";
    const note = await getNoteFile(id);
    if (!note) return new Response(`Note not found: ${id}`, { status: 404 });
    const { file, filePath } = note;

    const stat = await file.stat();
    try {
      compiler.evictCache(10);
      const vectorBytes = compiler.vector({
        mainFilePath: filePath,
        inputs: { preview: preview ? "1" : "0", colorScheme },
      }) as Uint8Array;

      return new Response(vectorBytes, {
        headers: {
          "Content-Type": "application/octet-stream",
          "Cache-Control": "no-store",
          "X-Note-Id": id,
          ...(stat
            ? { "Last-Modified": new Date(stat.mtimeMs).toUTCString() }
            : {}),
        },
      });
    } catch (err) {
      const message = extractTypstErrorText(err);
      // console.error(`Failed compiling vector for ${id}.typ:`, message);

      return new Response(message, {
        status: 422,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }
  },

  "GET /api/note/:id/pdf": async (_req, _server, params) => {
    const id = params.id ?? "";
    const note = await getNoteFile(id);
    if (!note) return new Response(`Note not found: ${id}`, { status: 404 });
    const { file, filePath } = note;

    const stat = await file.stat();
    try {
      compiler.evictCache(10);
      const pdfBytes = compiler.pdf({
        mainFilePath: filePath,
      }) as Uint8Array;

      return new Response(pdfBytes, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${encodeURIComponent(id)}.pdf"`,
          "Cache-Control": "no-store",
          "X-Note-Id": id,
          ...(stat
            ? { "Last-Modified": new Date(stat.mtimeMs).toUTCString() }
            : {}),
        },
      });
    } catch (err) {
      // console.error(`Failed compiling PDF for ${id}.typ:`, err);
      return new Response(extractTypstErrorText(err), {
        status: 422,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }
  },
};
