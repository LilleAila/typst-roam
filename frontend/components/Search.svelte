<script lang="ts">
  let popoverElement: HTMLUListElement;
  let inputElement: HTMLInputElement;
  let searchQuery = $state("");

  interface SearchResult {
    id: string;
    title: string;
    file_path: string;
    tags: string[];
  }

  let selectedResult = $state(0);
  let results = $state<SearchResult[]>([]);

  $effect(() => {
    if (results.length == 0) selectedResult = 0;
    else if (selectedResult >= results.length)
      selectedResult = results.length - 1;
  });

  function openResult(result: SearchResult) {
    window.location.hash = `#/notes/${result.id}`;
    openNote();
  }

  $effect(() => {
    const q = searchQuery.trim();

    if (!q) {
      results = [];
      selectedResult = 0;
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
          selectedResult = 0;
          return;
        }
        results = (await response.json()) as SearchResult[];
      } catch (err) {
        if (err instanceof DOMException && err.name == "AbortError") return;
        results = [];
        selectedResult = 0;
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

  function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;

    if (target.isContentEditable) return true;
    if (target.closest('[contenteditable="true"], [contenteditable=""]')) {
      return true;
    }

    const tag = target.tagName;
    if (tag === "TEXTAREA" || tag === "SELECT") return true;

    if (tag === "INPUT") {
      const input = target as HTMLInputElement;
      const nonTextTypes = new Set([
        "button",
        "checkbox",
        "color",
        "file",
        "hidden",
        "image",
        "radio",
        "range",
        "reset",
        "submit",
      ]);
      return !nonTextTypes.has(input.type);
    }

    return false;
  }

  function handleKeydown(event: KeyboardEvent) {
    if (
      event.key != "/" ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.defaultPrevented
    )
      return;

    if (
      isEditableTarget(event.target) ||
      isEditableTarget(document.activeElement)
    )
      return;

    event.preventDefault();
    inputElement.focus();
    popoverElement.showPopover();
  }

  function handleInputKeydown(event: KeyboardEvent) {
    if (!popoverElement.matches(":popover-open") || results.length == 0) {
      if (event.key == "Enter") event.preventDefault();
      return;
    }

    const key = event.key;
    const ctrl =
      event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;

    if (key == "ArrowDown" || (ctrl && key == "j")) {
      event.preventDefault();
      selectedResult = (selectedResult + 1) % results.length;
    } else if (key == "ArrowUp" || (ctrl && key == "k")) {
      event.preventDefault();
      selectedResult = (selectedResult - 1 + results.length) % results.length; // JS is weird with mod
    } else if (key == "Enter") {
      event.preventDefault();
      const target = results[selectedResult] ?? results[0];
      if (target) {
        openResult(target);
      }
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<div>
  <label class="input w-100" style="anchor-name:--anchor-search">
    <kbd class="kbd">/</kbd>
    <input
      type="search"
      required
      placeholder="Search..."
      onclick={() => popoverElement.showPopover()}
      onkeydown={handleInputKeydown}
      bind:value={searchQuery}
      bind:this={inputElement}
    />
  </label>

  <ul
    class="dropdown menu rounded-box bg-base-200 shadown-sm w-100"
    style="position-anchor:--anchor-search"
    popover
    bind:this={popoverElement}
  >
    {#if results.length > 0}
      {#each results as result, i (result.id)}
        <li>
          <a
            href="/#/notes/{result.id}"
            class:menu-active={i == selectedResult}
            onmouseenter={() => (selectedResult = i)}
            onclick={openNote}
          >
            {result.title}

            <div class="flex gap-2 ml-2">
              {#each result.tags as tag}
                <span class="badge badge-primary badge-soft font-bold">
                  #{tag}
                </span>
              {/each}
            </div>
          </a>
        </li>
      {/each}
    {:else}
      <li><a href="/#" class="pointer-events-none">No results...</a></li>
    {/if}
  </ul>
</div>
