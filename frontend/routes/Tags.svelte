<script lang="ts">
  import { onMount } from "svelte";
  import type { Note } from "../../shared/types";
  import NoteList from "../components/NoteList.svelte";

  interface Props {
    params: { id: string };
  }
  let { params }: Props = $props();
  const tagId = $derived(params.id);
  let notes = $state<Note[]>([]);

  async function fetchTagNotes(id: string) {
    const response = await fetch(`/api/tags/${id}/notes`);
    const result = (await response.json()) as Note[];
    console.log(response, result);
    notes = result;
  }

  onMount(async () => {
    await fetchTagNotes(tagId);
  });

  $effect(() => {
    fetchTagNotes(tagId);
  });
</script>

<div class="p-4">
  <h2 class="mb-4">
    Notes for tag
    <span class="badge badge-soft badge-primary badge-xl ml-2">
      #{tagId}
    </span>
  </h2>

  <NoteList {notes} />
</div>
