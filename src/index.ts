import path from "node:path";
import { match } from "path-to-regexp";
import { DB_URL, PORT } from "./config";
import { eventRoutes } from "./events";
import { typstRoutes } from "./typst";
import { formatError, type RouteHandler } from "./lib";
import { initDb } from "./db";
import { syncDb, watchNotesDir } from "./syncDb";
import { miscRoutes } from "./misc";

const SOURCE_DIR = Bun.env.SOURCE_DIR ?? path.resolve(import.meta.dir, "..");
const DIST_DIR = path.resolve(SOURCE_DIR, "dist", "public");

const rendererWasmPath = Bun.resolveSync(
  "@myriaddreamin/typst-ts-renderer/pkg/typst_ts_renderer_bg.wasm",
  import.meta.dir,
);

initDb(DB_URL);
syncDb();
watchNotesDir();

const routes: Record<string, RouteHandler> = {
  "GET /api/health": () => new Response("OK", { status: 200 }),

  "GET /wasm/typst_ts_renderer_bg.wasm": () =>
    new Response(Bun.file(rendererWasmPath), {
      headers: { "Content-Type": "application/wasm" },
    }),

  ...eventRoutes,
  ...typstRoutes,
  ...miscRoutes,
};

const serveStaticFile = async (pathname: string): Promise<Response | null> => {
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    return new Response("Bad Request", { status: 400 });
  }

  const relativePath =
    decodedPath === "/" ? "index.html" : decodedPath.replace(/^\/+/, "");
  const resolvedPath = path.resolve(DIST_DIR, relativePath);

  const distPrefix = DIST_DIR.endsWith(path.sep)
    ? DIST_DIR
    : `${DIST_DIR}${path.sep}`;
  if (!resolvedPath.startsWith(distPrefix))
    return new Response("Forbidden", { status: 403 });

  const file = Bun.file(resolvedPath);
  if (await file.exists()) {
    return new Response(file);
  }

  return null;
};

console.log(`Starting on port ${PORT}...`);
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

      if (req.method == "GET" || req.method == "HEAD") {
        const staticResponse = await serveStaticFile(url.pathname);
        if (staticResponse) return staticResponse;
      }

      return new Response("Not Found", { status: 404 });
    } catch (err) {
      if (err instanceof Response) return err;
      console.error(err);
      return new Response(formatError(err), { status: 500 });
    }
  },
});
