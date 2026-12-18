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
  <div class="mb-4">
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
  </div>

  <div class="mb-4">
    <h2 class="mb-4">Recent Notes</h2>
    <ul class="menu w-full bg-base-100 rounded-xl shadow-lg">
      {#each notes as note (note.id)}
        <li><a href="/#/notes/{note.id}">{note.title}</a></li>
      {/each}
    </ul>
  </div>

  <div class="mb-4">
    <h2 class="mb-4">Tags</h2>
    <ul class="menu w-full rounded-xl shadow-lg">
      <li>
        <a href="/#/tags/abc">
          <span class="badge badge-primary badge-soft font-bold">#abc</span> (5 notes)
        </a>
      </li>
      <li>
        <a href="/#/tags/def">
          <span class="badge badge-primary badge-soft font-bold">#def</span> (5 notes)
        </a>
      </li>
    </ul>
  </div>

  <div class="mb-4">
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
  </div>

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
        <tr>
          <td><span class="badge badge-success w-full">DONE</span></td>
          <td><span class="badge badge-error badge-soft w-full">High</span></td>
          <td>Do something</td>
          <td class="text-right">
            <a class="btn btn-ghost" href="/#/notes/test">Test note A</a>
          </td>
          <td class="text-right">
            <span class="text-base-content/60">No deadline</span>
          </td>
        </tr>
        <tr>
          <td><span class="badge badge-info w-full">WIP</span></td>
          <td><span class="badge badge-success w-full">Low</span></td>
          <td>Do something else</td>
          <td class="text-right">
            <a class="btn btn-ghost" href="/#/notes/test2">Test note B</a>
          </td>
          <td class="text-right">
            <span class="text-base-content/60">No deadline</span>
          </td>
        </tr>
        <tr>
          <td><span class="badge badge-warning w-full">TODO</span></td>
          <td><span class="badge badge-warning w-full">Medium</span></td>
          <td>Do something else</td>
          <td class="text-right">
            <a class="btn btn-ghost" href="/#/notes/test2">Test note B</a>
          </td>
          <td class="text-right">
            <span class="text-base-content/60">2026-12-20</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="mb-4">
    <h2 class="mb-4">Orphan notes</h2>
    <ul class="menu w-full bg-base-100 rounded-xl shadow-lg">
      <li><a href="/#/notes/test2">Test note B</a></li>
    </ul>
  </div>
</div>
