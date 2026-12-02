import { watch } from "node:fs";
import { basename } from "node:path";
import { NOTES_DIR } from "./config";
import { compiler, validNoteId } from "./typst";
import type { RouteHandler } from "./lib";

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

export const eventRoutes: Record<string, RouteHandler> = {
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
};
