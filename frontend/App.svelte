<script lang="ts">
  import Router from "svelte-spa-router";

  import { viewConfig } from "./lib/config.svelte.ts";
  import Index from "./routes/Index.svelte";
  import Notes from "./routes/Notes.svelte";
  import Tags from "./routes/Tags.svelte";

  const routes = {
    "/": Index,
    "/notes/:id": Notes,
    "/tags/:id": Tags,
  };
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
      <input
        type="checkbox"
        class="checkbox"
        bind:checked={viewConfig.printLayout}
      />
      <span>Print-layout</span>
    </label>

    <select class="select w-auto" bind:value={viewConfig.colorScheme}>
      <option disabled>Choose a color scheme</option>
      <option selected value="default">Default Theme</option>
      <option value="gruvbox-dark">Gruvbox Dark</option>
    </select>
  </div>
</div>

<div>
  <Router {routes} />
</div>
