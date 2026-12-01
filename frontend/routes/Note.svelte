<script lang="ts">
  import { createTypstRenderer } from "@myriaddreamin/typst.ts";
  import { onMount } from "svelte";
  import { formatDateTime } from "../lib";
  import { Download, Search } from "@lucide/svelte";

  interface Props {
    params: { id: string };
  }
  let { params }: Props = $props();
  const noteId = $derived(params.id);

  interface NoteMeta {
    id: string;
    vectorUrl: string;
    size: number;
    mtimeMs: number;
    birthtimeMs: number;
  }

  let previewContainer: HTMLDivElement;
  let loading = $state(true);
  let meta = $state<NoteMeta>({} as NoteMeta);

  // Re-use the same renderer when switching notes
  let rendererPromise: Promise<ReturnType<typeof createTypstRenderer>> | null =
    null;
  function getRenderer() {
    if (!rendererPromise) {
      rendererPromise = (async () => {
        const renderer = createTypstRenderer();
        await renderer.init({
          getModule: () => "/wasm/typst_ts_renderer_bg.wasm",
        });
        return renderer;
      })();
    }
    return rendererPromise;
  }

  function rewriteNoteLinks(container: HTMLElement) {
    const prefix = "typst-note://";
    const anchors = container.querySelectorAll<SVGAElement | HTMLAnchorElement>(
      "a",
    );

    for (const anchor of anchors) {
      const href =
        anchor.getAttribute("href") ?? anchor.getAttribute("xlink:href") ?? "";
      if (!href.startsWith(prefix)) continue;

      const id = href.slice(prefix.length);
      const newHref = `/#/note/${id}`;

      if (anchor.hasAttribute("href")) anchor.setAttribute("href", newHref);
      if (anchor.hasAttribute("xlink:href"))
        anchor.setAttribute("xlink:href", newHref);
      anchor.setAttribute("target", "_self");
    }
  }

  async function fetchNoteMeta(id: string) {
    const response = await fetch(`/api/notes/${id}`);
    const result = await response.json();
    meta = result as NoteMeta;
  }

  async function fetchNote(id: string, doLoading = false) {
    if (doLoading) loading = true;

    await fetchNoteMeta(id);

    const renderer = await getRenderer();
    const res = await fetch(`${meta.vectorUrl}`, {
      cache: "no-store",
    });
    const vectorData = new Uint8Array(await res.arrayBuffer());

    const svg = await renderer.runWithSession(async (session) => {
      renderer.manipulateData({
        renderSession: session,
        action: "reset",
        data: vectorData,
      });
      return renderer.renderSvg({ renderSession: session });
    });

    previewContainer.innerHTML = svg;
    rewriteNoteLinks(previewContainer);

    loading = false;
  }

  onMount(() => {
    let source: EventSource | null = null;
    let closed = false;

    const connectSse = () => {
      if (closed) return;
      source?.close();
      source = new EventSource("/api/events");
      const onNoteUpdated = (event: MessageEvent<string>) => {
        try {
          const data = JSON.parse(event.data) as { id?: string };
          if (data.id == noteId) fetchNote(noteId);
        } catch {}
      };
      source.addEventListener("note-updated", onNoteUpdated);
    };

    const onVisibilityOrFocus = () => {
      if (document.visibilityState == "visible") {
        if (!source || source.readyState == EventSource.CLOSED) connectSse();
        fetchNote(noteId, false);
      }
    };

    connectSse();
    document.addEventListener("visibilitychange", onVisibilityOrFocus);
    window.addEventListener("focus", onVisibilityOrFocus);

    return () => {
      closed = true;
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.removeEventListener("focus", onVisibilityOrFocus);
      source?.close();
    };
  });

  $effect(() => {
    fetchNote(noteId, true);
  });
</script>

<div class="navbar bg-base-100 shadow-sm p-4">
  <div class="navbar-start">
    <a class="btn btn-ghost text-xl p-4" href="/#/">Typst-roam</a>
  </div>
  <div class="navbar-center">
    <label class="input w-100">
      <input type="search" required placeholder="Search..." />
    </label>
  </div>
  <div class="navbar-end flex flex-row gap-4 items-center">
    <label class="flex flex-row gap-2 items-center h-full cursor-pointer">
      <input type="checkbox" class="checkbox" />
      <span>Print-layout</span>
    </label>

    <select class="select w-auto">
      <option disabled>Choose a color scheme</option>
      <option selected>Default Light</option>
      <option>Gruvbox Dark</option>
    </select>
  </div>
</div>

<div>
  {#if loading}
    <span>Loading...</span>
  {/if}

  <div
    class="p-4 flex flex-row gap-12 justify-center items-center mb-4 sticky top-0 bg-base-100"
  >
    <span class="text-base-content/70">ID: {meta.id}</span>

    <span>{formatDateTime(new Date(meta.mtimeMs))}</span>

    <div class="tooltip tooltip-bottom" data-tip="Download PDF">
      <button class="btn btn-soft btn-primary"><Download /> PDF</button>
    </div>
  </div>

  <div class="flex justify-center" class:hidden={loading}>
    <div
      bind:this={previewContainer}
      class="w-full max-w-5xl shadow-xl [&_svg]:block [&_svg]:w-full [&_svg]:h-auto"
    ></div>
  </div>
</div>
