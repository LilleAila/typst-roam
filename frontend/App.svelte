<script lang="ts">
  import Router from "svelte-spa-router";

  import Note from "./routes/Note.svelte";
  import Index from "./routes/Index.svelte";

  const routes = {
    "/": Index,
    "/note/:id": Note,
  };
</script>

<Router {routes} />
