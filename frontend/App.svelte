<script lang="ts">
  import { createTypstRenderer } from "@myriaddreamin/typst.ts";
  import { onMount } from "svelte";

  const noteId = "test";
  let previewContainer: HTMLDivElement;

  let loading = $state(true);

  onMount(async () => {
    loading = true;

    const renderer = createTypstRenderer();
    await renderer.init({
      getModule: () => "/wasm/typst_ts_renderer_bg.wasm",
    });

    const res = await fetch(`/api/notes/${noteId}/vector`, {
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

    loading = false;
  });
</script>

<div>
  {#if loading}
    <span>Loading...</span>
  {/if}

  <div class="flex justify-center">
    <div
      bind:this={previewContainer}
      class="w-full max-w-5xl shadow-xl [&_svg]:block [&_svg]:w-full [&_svg]:h-auto"
    ></div>
  </div>
</div>
