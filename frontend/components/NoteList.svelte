<script lang="ts">
  import type { Note } from "../../shared/types";

  interface Props {
    notes: Note[];
  }
  let { notes }: Props = $props();
</script>

<ul class="menu w-full bg-base-100 rounded-xl shadow-lg">
  {#each notes as note (note.id)}
    <li>
      <a href="/#/notes/{note.id}">
        {note.title}
        <div class="flex gap-2 ml-2">
          {#each note.tags as tag}
            <span class="badge badge-primary badge-soft font-bold">
              #{tag}
            </span>
          {/each}
        </div>
      </a>
    </li>
  {/each}
</ul>
