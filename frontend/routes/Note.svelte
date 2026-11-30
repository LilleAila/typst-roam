<script lang="ts">
  import { createTypstRenderer } from "@myriaddreamin/typst.ts";
  import { onMount } from "svelte";

  interface Props {
    params: { id: string };
  }
  let { params }: Props = $props();
  const noteId = $derived(params.id);

  let previewContainer: HTMLDivElement;
  let loading = $state(true);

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

  async function fetchNote(id: string, doLoading = false) {
    if (doLoading) loading = true;

    const renderer = await getRenderer();
    const res = await fetch(`/api/notes/${id}/vector`, {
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

<div>
  {#if loading}
    <span>Loading...</span>
  {/if}

  <div class="flex justify-center" class:hidden={loading}>
    <div
      bind:this={previewContainer}
      class="w-full max-w-5xl shadow-xl [&_svg]:block [&_svg]:w-full [&_svg]:h-auto"
    ></div>
  </div>
</div>
