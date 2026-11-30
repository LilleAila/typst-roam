import { resolve, join } from "node:path";
import { NodeCompiler } from "@myriaddreamin/typst-ts-node-compiler";

const NOTES_DIR = resolve("./notes");
const PORT = 8765;

// Keep one warm compiler instance across all requests
const compiler = NodeCompiler.create({
  workspace: NOTES_DIR,
});

// Resolve the local WASM binary so the browser doesn't need a CDN
const rendererWasmPath = Bun.resolveSync(
  "@myriaddreamin/typst-ts-renderer/pkg/typst_ts_renderer_bg.wasm",
  import.meta.dir,
);

function renderShellHtml(noteId: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${noteId} — Typst Roam</title>
  <style>
    body {
      margin: 0;
      padding: 2rem;
      background: #18181b;
      color: #f4f4f5;
      font-family: system-ui, sans-serif;
      display: flex;
      justify-content: center;
    }
    #viewer {
      background: white;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
      max-width: 100%;
    }
    #viewer svg {
      display: block;
      max-width: 100%;
      height: auto;
    }
  </style>
</head>
<body>
  <div id="viewer">Compiling ${noteId}...</div>

  <script type="module">
    import { $typst } from "https://esm.sh/@myriaddreamin/typst.ts";

    // Point the WASM renderer to our local Bun endpoint
    $typst.setRendererInitOptions({
      getModule: () => "/wasm/typst_ts_renderer_bg.wasm",
    });

    const viewer = document.getElementById("viewer");
    const res = await fetch("/api/notes/${encodeURIComponent(noteId)}/vector");

    if (!res.ok) {
      viewer.textContent = "Error: " + (await res.text());
    } else {
      const vectorData = new Uint8Array(await res.arrayBuffer());
      const svg = await $typst.svg({ vectorData });
      viewer.innerHTML = svg;

      // Intercept typst-note:// links in the rendered SVG
      viewer.addEventListener("click", (e) => {
        const link = e.target.closest("a");
        if (!link) return;
        const href = link.getAttribute("href") || link.getAttribute("xlink:href") || "";
        if (href.startsWith("typst-note://")) {
          e.preventDefault();
          const targetId = href.slice("typst-note://".length);
          window.location.href = "/notes/" + encodeURIComponent(targetId);
        }
      });
    }
  </script>
</body>
</html>`;
}

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);

    // 1. Serve the local renderer WASM binary
    if (url.pathname === "/wasm/typst_ts_renderer_bg.wasm") {
      return new Response(Bun.file(rendererWasmPath), {
        headers: { "Content-Type": "application/wasm" },
      });
    }

    // 2. Compile a specific note to Reflexo binary vector format
    const vectorMatch = url.pathname.match(/^\/api\/notes\/([^/]+)\/vector$/);
    if (vectorMatch) {
      const noteId = decodeURIComponent(vectorMatch[1]);
      // Prevent path traversal
      if (noteId.includes("..") || noteId.includes("/")) {
        return new Response("Invalid note ID", { status: 400 });
      }

      const mainFilePath = join(NOTES_DIR, `${noteId}.typ`);
      if (!(await Bun.file(mainFilePath).exists())) {
        return new Response(`Note not found: ${noteId}.typ`, { status: 404 });
      }

      try {
        // Evict stale file cache before compiling so edits on disk are picked up
        compiler.evictCache(10);
        const vectorBytes = compiler.vector({
          mainFilePath,
          inputs: { preview: "1" },
        });

        return new Response(vectorBytes, {
          headers: {
            "Content-Type": "application/octet-stream",
            "Cache-Control": "no-store",
          },
        });
      } catch (err: any) {
        console.error("Compile error:", err);
        const detail =
          err instanceof Error
            ? `${err.message}\n${err.stack ?? ""}`
            : JSON.stringify(err, null, 2);
        return new Response(detail, { status: 500 });
      }
    }

    // 3. Per-note HTML view (supports multiple open tabs independently)
    const notePageMatch = url.pathname.match(/^\/notes\/([^/]+)$/);
    if (notePageMatch) {
      const noteId = decodeURIComponent(notePageMatch[1]);
      return new Response(renderShellHtml(noteId), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    return new Response("Try /notes/test", { status: 404 });
  },
});

console.log(
  `Typst Reflexo server running at http://localhost:${PORT}/notes/test`,
);
