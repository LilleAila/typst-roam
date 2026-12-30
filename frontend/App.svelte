<script lang="ts">
  import Router from "svelte-spa-router";

  import { viewConfig } from "./lib/config.svelte.ts";
  import Index from "./routes/Index.svelte";
  import Notes from "./routes/Notes.svelte";
  import Tags from "./routes/Tags.svelte";

  import Search from "./components/Search.svelte";
  import Graph from "./routes/Graph.svelte";
  import { GraphStar } from "@lucide/svelte";

  const routes = {
    "/": Index,
    "/notes/:id": Notes,
    "/tags/:id": Tags,
    "/graph": Graph,
  };
</script>

<div class="navbar bg-base-100 shadow-sm p-4">
  <div class="navbar-start gap-2">
    <div class="tooltip tooltip-bottom">
      <a class="btn btn-ghost text-xl p-4" href="/#/">Typst-roam</a>
      <span class="tooltip-content z-100">Dashboard</span>
    </div>

    <div class="tooltip tooltip-bottom">
      <a href="/#/graph" class="btn btn-ghost btn-square"><GraphStar /></a>
      <span class="tooltip-content z-100">Graph view</span>
    </div>
  </div>
  <div class="navbar-center">
    <Search />
  </div>
  <div class="navbar-end flex flex-row gap-4 items-center">
    <label class="flex flex-row gap-2 items-center h-full cursor-pointer">
      <input
        type="checkbox"
        class="checkbox"
        bind:checked={viewConfig.printLayout}
      />
      <span>Print&nbsp;layout</span>
    </label>

    <select
      class="select w-auto cursor-pointer"
      bind:value={viewConfig.colorScheme}
    >
      <option disabled>Choose a color scheme</option>
      <option selected value="light">Light Theme</option>
      <option value="gruvbox-dark">Gruvbox Dark</option>
    </select>
  </div>
</div>

<div>
  <Router {routes} />
</div>
