<script lang="ts">
  import { onMount } from "svelte";
  import type { Note } from "../../shared/types";
  import { ArrowLeft, ArrowRight } from "@lucide/svelte";
  import NoteList from "./NoteList.svelte";

  const now = new Date();
  let year = $state(now.getFullYear());
  let month = $state(now.getMonth());

  let dailyNotes = $state<Record<string, Note[]>>({});
  let activeDay = $state<number>(now.getDate());

  async function fetchDailies() {
    const response = await fetch(`/api/notes/daily?y=${year}&m=${month + 1}`);
    if (!response.ok) throw new Error("Request to /api/notes/daily failed");
    const result = await response.json();
    console.log("Dailies", result);
    dailyNotes = result;
  }

  onMount(() => {
    (async () => {
      await fetchDailies();
    })();
  });

  const startOffset = (year: number, month: number): number =>
    (new Date(year, month, 1).getDay() + 6) % 7;

  const getMonthDays = (year: number, month: number): number[] => {
    // Overflows to last day of previous month, so month+1, 0 becomes last day in month
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, i) => i + 1);
  };

  const getDate = (year: number, month: number, day: number): string => {
    const parts = [
      String(year).padStart(4, "0"),
      String(month + 1).padStart(2, "0"),
      String(day).padStart(2, "0"),
    ];
    return parts.join("-");
  };

  const incrementMonth = async (delta: number) => {
    const next = new Date(year, month + delta, 1);
    year = next.getFullYear();
    month = next.getMonth();
    activeDay =
      year == now.getFullYear() && month == now.getMonth() ? now.getDate() : 1;
    fetchDailies();
  };

  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];

  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  let activeDate = $state<string>("");
  $effect(() => {
    activeDate = getDate(year, month, activeDay);
    console.log(activeDate);
  });
</script>

<div>
  <div
    class="grid border-2 border-base-300 rounded-xl md:grid-cols-[26em_auto_auto_1fr] grid-cols-1"
  >
    <div class="grid grid-cols-7 gap-4 text-center w-full p-4">
      <div class="col-span-7 mb-4 flex gap-2 justify-between items-center">
        <button
          class="btn btn-square btn-ghost btn-circle btn-lg"
          onclick={async () => await incrementMonth(-1)}
        >
          <ArrowLeft />
        </button>
        <h2>{months[month]} {year}</h2>
        <button
          class="btn btn-square btn-ghost btn-circle btn-lg"
          onclick={async () => await incrementMonth(1)}
        >
          <ArrowRight />
        </button>
      </div>
      {#each days as day}
        <span class="font-bold">{day}</span>
      {/each}
      {#each Array.from({ length: startOffset(year, month) }) as _}
        <div></div>
      {/each}
      {#each getMonthDays(year, month) as day}
        <div>
          <button
            class="btn btn-square {Object.hasOwn(
              dailyNotes,
              getDate(year, month, day),
            )
              ? 'btn-primary btn-soft'
              : 'btn-ghost'} {day == activeDay
              ? 'border-2 border-primary'
              : ''} btn-circle"
            onclick={() => (activeDay = day)}
          >
            {day}
          </button>
        </div>
      {/each}
    </div>

    <!-- THe one orthogonal to the grid direction is hidden, so including both is fine -->
    <div class="divider divider-horizontal"></div>
    <div class="divider divider-vertical"></div>

    <div class="p-4">
      <h2 class="text-center mb-4">
        Notes for {activeDate}
      </h2>

      <div class="text-center">
        {#if dailyNotes[activeDate]}
          <NoteList notes={dailyNotes[activeDate]!} />
        {:else}
          <span class="text-base-content/70">No notes found..</span>
        {/if}
      </div>
    </div>
  </div>
</div>
