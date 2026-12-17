<script lang="ts">
  let popoverElement: HTMLUListElement;
  let inputElement: HTMLInputElement;
  let searchQuery = $state("");

  interface SearchResult {
    id: string;
    title: string;
    file_path: string;
  }

  let results = $state<SearchResult[]>([]);

  $effect(() => {
    const q = searchQuery.trim();

    if (!q) {
      results = [];
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/search/notes?q=${encodeURIComponent(q)}`,
          { signal: controller.signal },
        );
        if (!response.ok) {
          results = [];
          return;
        }
        results = (await response.json()) as SearchResult[];
      } catch (err) {
        if (err instanceof DOMException && err.name == "AbortError") return;
        results = [];
      }
    }, 50);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  });

  function openNote() {
    popoverElement.hidePopover();
    inputElement.blur();
    searchQuery = "";
    results = [];
  }
</script>

<div>
  <input
    class="input w-100"
    style="anchor-name:--anchor-search"
    type="search"
    required
    placeholder="Search..."
    onclick={() => popoverElement.showPopover()}
    bind:value={searchQuery}
    bind:this={inputElement}
  />

  <ul
    class="dropdown menu rounded-box bg-base-200 shadown-sm w-100"
    style="position-anchor:--anchor-search"
    popover
    bind:this={popoverElement}
  >
    {#if results.length > 0}
      {#each results as result}
        <li>
          <a href="/#/notes/{result.id}" onclick={openNote}>{result.title}</a>
        </li>
      {/each}
    {:else}
      <li><a href="/#" class="pointer-events-none">No results...</a></li>
    {/if}
  </ul>
</div>
