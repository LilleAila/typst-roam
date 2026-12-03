import { match } from "path-to-regexp";
import { DB_URL, PORT } from "./config";
import { eventRoutes } from "./events";
import { typstRoutes } from "./typst";
import { formatError, type RouteHandler } from "./lib";
import { openDb } from "./db";
import { syncDb, watchNotesDir } from "./syncDb";

const rendererWasmPath = Bun.resolveSync(
  "@myriaddreamin/typst-ts-renderer/pkg/typst_ts_renderer_bg.wasm",
  import.meta.dir,
);

const db = openDb(DB_URL);
syncDb(db);
watchNotesDir(db);

const routes: Record<string, RouteHandler> = {
  "GET /api/health": () => new Response("OK", { status: 200 }),

  "GET /wasm/typst_ts_renderer_bg.wasm": () =>
    new Response(Bun.file(rendererWasmPath), {
      headers: { "Content-Type": "application/wasm" },
    }),

  ...eventRoutes,
  ...typstRoutes,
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
