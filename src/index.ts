import { watch } from "node:fs";
import { basename, join, resolve } from "node:path";
import { match } from "path-to-regexp";
import { NodeCompiler } from "@myriaddreamin/typst-ts-node-compiler";
import {
  QueriedPageCount,
  type QueriedHeading,
  type QueriedRef,
  type QueriedTarget,
} from "../shared/types";

const NOTES_DIR = resolve("./notes");
const PORT = 8765;

const compiler = NodeCompiler.create({
  workspace: NOTES_DIR,
  // inputs: { preview: "1" },
});

const validNoteId = /^[a-zA-Z0-9]+$/;

type NoteUpdateEvent = {
  id: string;
  updatedAt: number;
};

const sseClients = new Set<ReadableStreamDefaultController<Uint8Array>>();
const encoder = new TextEncoder();

function broadcastNoteUpdate(payload: NoteUpdateEvent) {
  const message = encoder.encode(
    `event: note-updated\ndata: ${JSON.stringify(payload)}\n\n`,
  );

  for (const controller of sseClients) {
    try {
      controller.enqueue(message);
    } catch {
      sseClients.delete(controller);
    }
  }
}

const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();

watch(NOTES_DIR, { recursive: true }, (_eventType, filename) => {
  if (!filename) return;
  const base = basename(filename.toString());
  if (!base.endsWith(".typ")) return;
  const id = base.replace(".typ", "");
  if (!validNoteId.test(id)) return;

  const oldTimer = pendingTimers.get(id);
  if (oldTimer) clearTimeout(oldTimer);

  pendingTimers.set(
    id,
    setTimeout(() => {
      pendingTimers.delete(id);
      compiler.evictCache(10);
      broadcastNoteUpdate({ id, updatedAt: Date.now() });
    }, 75),
  );
});

function formatError(err: unknown): string {
  if (err instanceof Error) {
    return `${err.message}${err.stack ? `\n${err.stack}` : ""}`;
  }
  try {
    return JSON.stringify(err, null, 2);
  } catch {
    return String(err);
  }
}

async function runTypstQuery<T>(
  filePath: string,
  expression: string,
  isPreview: boolean,
): Promise<T[]> {
  const proc = Bun.spawn([
    "typst",
    "eval",
    expression,
    "--in",
    filePath,
    "--input",
    `preview=${isPreview ? "1" : "0"}`,
  ]);

  const [exitCode, stdout, stderr] = await Promise.all([
    proc.exited,
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);

  if (exitCode != 0)
    throw new Error(`typst eval failed (${exitCode}): ${stderr.trim()}`);

  return JSON.parse(stdout) as T[];
}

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

const rendererWasmPath = Bun.resolveSync(
  "@myriaddreamin/typst-ts-renderer/pkg/typst_ts_renderer_bg.wasm",
  import.meta.dir,
);

type RouteHandler = (
  req: Request,
  server: unknown,
  params: Record<string, string>,
) => Response | Promise<Response>;

const routes: Record<string, RouteHandler> = {
  "GET /api/health": () => new Response("OK", { status: 200 }),

  "GET /wasm/typst_ts_renderer_bg.wasm": () =>
    new Response(Bun.file(rendererWasmPath), {
      headers: { "Content-Type": "application/wasm" },
    }),

  "GET /api/events": (req) => {
    let streamController: ReadableStreamDefaultController<Uint8Array> | null =
      null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;
    let closed = false;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (heartbeat) clearInterval(heartbeat);
      if (streamController) sseClients.delete(streamController);
      try {
        streamController?.close();
      } catch {}
    };

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        streamController = controller;
        sseClients.add(controller);
        controller.enqueue(encoder.encode(": connected\n\n"));

        heartbeat = setInterval(() => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(": ping\n\n"));
          } catch {
            cleanup();
          }
        }, 15_000); // ping every 15s

        req.signal.addEventListener("abort", cleanup);
      },
      cancel() {
        if (streamController) {
          sseClients.delete(streamController);
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  },

  "GET /api/notes/:id": async (req, _server, params) => {
    const previewFlag = new URL(req.url).searchParams.get("preview");
    const preview = previewFlag ? previewFlag.trim() == "true" : false;

    const id = params.id ?? "";
    if (!validNoteId.test(id))
      return new Response("Invalid note ID", { status: 400 });

    const filePath = join(NOTES_DIR, `${id}.typ`);
    const file = Bun.file(filePath);
    if (!(await file.exists())) {
      return new Response(`Note nout found: ${id}.typ`, { status: 404 });
    }

    const stat = await file.stat();

    const [targets, refs, pages, headings] = await Promise.all([
      runTypstQuery<QueriedTarget>(filePath, TARGETS_QUERY, preview),
      runTypstQuery<QueriedRef>(filePath, REFS_QUERY, preview),
      runTypstQuery<QueriedPageCount>(filePath, "query(<page-count>)", preview),
      runTypstQuery<QueriedHeading>(filePath, HEADINGS_QUERY, preview),
    ]);

    if (pages.length < 1)
      return new Response("Invalid document metadata", { status: 500 });
    const pageCount = pages[0]!.value;

    return Response.json({
      id,
      vectorUrl: `/api/notes/${encodeURIComponent(id)}/vector?preview=${preview}`,
      size: stat?.size ?? 0,
      mtimeMs: stat?.mtimeMs ?? 0,
      birthtimeMs: stat?.birthtimeMs ?? 0,
      targets,
      refs,
      pageCount,
      headings,
    });
  },

  "GET /api/notes/:id/vector": async (req, _server, params) => {
    const url = new URL(req.url);
    const previewFlag = url.searchParams.get("preview");
    const preview = previewFlag ? previewFlag.trim() == "true" : false;
    const colorScheme = url.searchParams.get("colorScheme") ?? "default";

    const id = params.id ?? "";
    if (!validNoteId.test(id))
      return new Response("Invalid note ID", { status: 400 });

    const filePath = join(NOTES_DIR, `${id}.typ`);
    const file = Bun.file(filePath);
    if (!(await file.exists())) {
      return new Response(`Note nout found: ${id}.typ`, { status: 404 });
    }

    const stat = await file.stat();
    try {
      compiler.evictCache(10);
      const vectorBytes = compiler.vector({
        mainFilePath: filePath,
        inputs: { preview: preview ? "1" : "0", colorScheme },
      }) as unknown as Uint8Array;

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
      console.error(`Failed compiling vector for ${id}.typ:`, err);
      return new Response(formatError(err), { status: 500 });
    }
  },

  "GET /api/notes/:id/pdf": async (_req, _server, params) => {
    const id = params.id ?? "";
    if (!validNoteId.test(id))
      return new Response("Invalid note ID", { status: 400 });

    const filePath = join(NOTES_DIR, `${id}.typ`);
    const file = Bun.file(filePath);
    if (!(await file.exists()))
      return new Response(`Note not found: ${id}.typ`, { status: 404 });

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
      console.error(`Failed compiling PDF for ${id}.typ:`, err);
      return new Response(formatError(err), { status: 500 });
    }
  },
};

Bun.serve({
  port: PORT,
  idleTimeout: 120,
  async fetch(req, server) {
    const url = new URL(req.url);

    try {
      for (const [routeKey, handler] of Object.entries(routes)) {
        const [routeMethod, routePath] = routeKey.split(" ");
        if (routeMethod != req.method) continue;
        const matcher = match<Record<string, string>>(routePath!, {
          decode: decodeURIComponent,
        });
        const result = matcher(url.pathname);

        if (result) {
          return await handler(req, server, result.params);
        }
      }

      return new Response("Not Found", { status: 404 });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error(err);
      return new Response(formatError(err), { status: 500 });
    }
  },
});
