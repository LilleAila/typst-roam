<script lang="ts">
  import { onMount } from "svelte";
  import type { Note } from "../../shared/types";
  import NoteList from "../components/NoteList.svelte";
  import { formatDateTime } from "../lib";
  import NotesGraph from "../components/NotesGraph.svelte";
  import { GraphStar } from "@lucide/svelte";
  import DailyNotes from "../components/DailyNotes.svelte";

  interface Todo {
    id: number;
    note_id: string;
    state: string;
    priority: string;
    body: string;
    deadline: string | null;
    note_title: string;
  }

  interface Tag {
    tag: string;
    note_count: number;
  }

  let recents = $state<Note[]>([]);
  let orphans = $state<Note[]>([]);
  let todos = $state<Todo[]>([]);
  let tags = $state<Tag[]>([]);

  async function fetchList<T>(endpoint: string) {
    const response = await fetch(endpoint);
    const result = (await response.json()) as T[];
    return result;
  }

  onMount(async () => {
    recents = await fetchList<Note>("/api/notes/recent");
    orphans = await fetchList<Note>("/api/notes/orphans");
    todos = await fetchList<Todo>("/api/todos");
    tags = await fetchList<Tag>("/api/tags");

    // console.log(todos);
  });
</script>

<div class="p-4">
  <!-- <div class="mb-4">
    <h2>Pinned notes</h2>
    <div class="grid grid-cols-[repeat(auto-fit,minmax(20rem,1fr))] p-4 gap-4">
      {#each Array.from({ length: 6 })}
        <div class="shadow-lg rounded-xl card">
          <div class="card-body">
            <div class="card-title mb-2">
              <a
                class="hover:bg-base-300 transition-colors py-2 px-3 rounded-box"
                href="/#/notes/test">Test note A</a
              >
            </div>
            <div class="flex flex-wrap gap-2">
              {#each Array.from({ length: 10 })}
                <a href="/#/tags/abc">
                  <span
                    class="badge badge-primary badge-soft font-bold hover:bg-primary/20 transition-colors"
                  >
                    #abc
                  </span>
                </a>
              {/each}
            </div>
          </div>
        </div>
      {/each}
    </div>
  </div> -->

  <div class="mb-4">
    <h2 class="mb-4">Recent Notes</h2>
    <div class="w-full rounded-xl shadow-lg">
      <NoteList notes={recents} />
    </div>
  </div>

  <div class="mb-4">
    <h2 class="mb-4">Tags</h2>
    <ul class="menu w-full rounded-xl shadow-lg">
      {#each tags as tag (tag.tag)}
        <li>
          <a href="/#/tags/{tag.tag}">
            <span class="badge badge-primary badge-soft font-bold"
              >#{tag.tag}</span
            >
            ({tag.note_count} note{tag.note_count > 1 ? "s" : ""})
          </a>
        </li>
      {/each}
    </ul>
  </div>

  <!-- <div class="mb-4">
    <h2 class="mb-4">Stats</h2>
    <div class="stats rounded-xl shadow-lg">
      <div class="stat">
        <div class="stat-title">Number of notes</div>
        <div class="stat-value">1234</div>
      </div>
      <div class="stat">
        <div class="stat-title">Daily notes</div>
        <div class="stat-value">28139</div>
      </div>
      <div class="stat">
        <div class="stat-title">Total words</div>
        <div class="stat-value">1221319</div>
      </div>
      <div class="stat">
        <div class="stat-title">Total links</div>
        <div class="stat-value">1729</div>
      </div>
      <div class="stat">
        <div class="stat-title">Assets</div>
        <div class="stat-value">3</div>
      </div>
    </div>
  </div> -->

  <div class="rounded-xl bg-base-100 shadow-lg mb-4">
    <h2 class="mb-4">Agenda</h2>
    <table class="table">
      <thead>
        <tr>
          <th class="w-24">State</th>
          <th class="w-28">Priority</th>
          <th>Description</th>
          <th class="w-36 text-right">Note</th>
          <th class="w-28 text-right">Deadline</th>
        </tr>
      </thead>
      <tbody>
        {#each todos as todo}
          <tr>
            <td>
              <span
                class="badge w-full {todo.state == 'DONE'
                  ? 'badge-success'
                  : todo.state == 'WIP'
                    ? 'badge-info'
                    : 'badge-warning'}"
              >
                {todo.state}
              </span>
            </td>
            <td
              ><span
                class="badge {todo.priority == 'Low'
                  ? 'badge-success'
                  : todo.priority == 'Medium'
                    ? 'badge-warning'
                    : 'badge-error'} w-full"
              >
                {todo.priority}
              </span>
            </td>
            <td>{todo.body}</td>
            <td class="text-right">
              <a class="btn btn-ghost" href="/#/notes/{todo.note_id}">
                {todo.note_title}
              </a>
            </td>
            <td class="text-right">
              {#if todo.deadline}
                <span class="underline italic">
                  {formatDateTime(new Date(todo.deadline!), true)}
                </span>
              {:else}
                <span class="text-base-content/60">No deadline</span>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <div class="mb-4">
    <h2 class="mb-4">Daily notes</h2>
    <DailyNotes />
  </div>

  <div class="mb-4">
    <h2 class="mb-4">Orphan notes</h2>
    <div class="w-full rounded-xl shadow-lg">
      <NoteList notes={orphans} />
    </div>
  </div>

  <div class="w-full h-160 p-4 border-4 border-base-300 rounded-xl relative">
    <NotesGraph />

    <div class="absolute top-2 right-2 z-10">
      <div class="tooltip tooltip-left" data-tip="Fullscreen graph">
        <a href="/#/graph" class="btn btn-ghost btn-square"><GraphStar /></a>
      </div>
    </div>
  </div>
</div>
