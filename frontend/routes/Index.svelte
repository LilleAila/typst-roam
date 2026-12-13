<script lang="ts">
  import { onMount } from "svelte";

  interface Note {
    id: string;
    title: string;
    file_path: string;
  }

  let notes = $state<Note[]>([]);

  async function fetchRecents() {
    const response = await fetch("/api/notes/recent");
    console.log(response);
    const result = (await response.json()) as Note[];
    console.log(result);
    notes = result;
  }

  onMount(async () => {
    await fetchRecents();
  });
</script>

<div class="p-4">
  <h2 class="mb-4">Recent Notes</h2>

  <ul class="menu w-full bg-base-200 rounded-box">
    {#each notes as note (note.id)}
      <li><a href="/#/notes/{note.id}">{note.title}</a></li>
    {/each}
  </ul>
</div>
