<script lang="ts">
  import { createTypstRenderer } from "@myriaddreamin/typst.ts";
  import { onMount } from "svelte";
  import { formatDateTime } from "../lib";
  import { viewConfig, type ViewConfig } from "../lib/config.svelte.ts";
  import { Download, PencilLine } from "@lucide/svelte";
  import type {
    QueriedHeading,
    QueriedRef,
    QueriedTarget,
  } from "../../shared/types.ts";

  interface Props {
    params: { id: string };
  }
  let { params }: Props = $props();
  const noteId = $derived(params.id);

  interface NoteLink {
    link_id: number;
    link_label: string;
    note_id: string;
    note_title: string;
  }

  interface NoteMeta {
    id: string;
    vectorUrl: string;
    pdfUrl: string;
    size: number;
    mtimeMs: number;
    birthtimeMs: number;
    targets: QueriedTarget[];
    refs: QueriedRef[];
    pageCount: number;
    headings: QueriedHeading[];
    links: NoteLink[];
    backlinks: NoteLink[];
    tags: string[];
  }

  interface OutlineNode {
    heading: QueriedHeading;
    children: OutlineNode[];
  }

  let previewContainer: HTMLDivElement;
  let headerElement: HTMLDivElement;
  let loading = $state(true);
  let meta = $state<NoteMeta>({} as NoteMeta);
  const outlineTree = $derived(buildOutlineTree(meta.headings));

  function getTargetMap(targets: QueriedTarget[]): Map<string, QueriedTarget> {
    const map = new Map<string, QueriedTarget>();
    for (const t of targets) {
      if (t.label && t.page != null && t.y != null) {
        map.set(t.label, t);
      }
    }
    return map;
  }

  function buildOutlineTree(headings: QueriedHeading[] = []): OutlineNode[] {
    const root: OutlineNode[] = [];
    const stack: OutlineNode[] = [];

    for (const heading of headings) {
      const level = Math.max(1, heading.level);
      const node: OutlineNode = { heading, children: [] };

      while (
        stack.length > 0 &&
        Math.max(1, stack[stack.length - 1]!.heading.level) >= level
      ) {
        stack.pop();
      }

      if (stack.length == 0) {
        root.push(node);
      } else {
        stack[stack.length - 1]!.children.push(node);
      }

      stack.push(node);
    }

    return root;
  }

  function getHeaderOffset(extraGap = 12): number {
    const rect = headerElement.getBoundingClientRect();
    return Math.max(0, rect.height) + extraGap;
  }

  function scrollToTarget(target: QueriedTarget, container: HTMLElement) {
    if (target.page == null || target.y == null) return;

    const svgs = Array.from(container.querySelectorAll<SVGSVGElement>("svg"));
    if (svgs.length == 0) return;

    const pageIndex = Math.max(0, Math.min(svgs.length - 1, target.page - 1));
    const svg = svgs[pageIndex]!;

    const rect = svg.getBoundingClientRect();
    const vb = svg.viewBox?.baseVal;
    const vbHeight = vb && vb.height > 0 ? vb.height : rect.height || 1;
    const scaleY = rect.height / vbHeight;

    const y =
      svgs.length > 1
        ? target.y * scaleY
        : ((target.page - 1) * getPageHeightPt(svg) + target.y) * scaleY;

    const absoluteTop = rect.top + window.scrollY + y - getHeaderOffset();

    window.scrollTo({
      top: Math.max(0, absoluteTop),
      behavior: "smooth",
    });
  }

  function scrollToHeading(heading: QueriedHeading) {
    if (!previewContainer || heading.page == null || heading.y == null) return;

    scrollToTarget(
      {
        label: heading.label ?? "",
        page: heading.page,
        x: heading.x,
        y: heading.y,
      },
      previewContainer,
    );
  }

  function getTotalPages(): number {
    let maxPage = meta.pageCount ?? 1;
    for (const r of meta.refs) if (r.fromPage > maxPage) maxPage = r.fromPage;
    for (const t of meta.targets) {
      if (t.page > maxPage) maxPage = t.page;
    }
    return Math.max(1, maxPage);
  }

  // NOTE: assumes all pages are equal in size, whic is usually the case but not necessarily always
  function getPageHeightPt(svg: SVGSVGElement): number {
    const vb = svg.viewBox?.baseVal;
    const vbHeight =
      vb && vb.height > 0 ? vb.height : svg.getBoundingClientRect().height;
    const totalPages = getTotalPages();
    return totalPages > 1 ? vbHeight / totalPages : vbHeight;
  }

  function resolveClickedTarget(
    anchor: SVGAElement | HTMLAnchorElement,
    event: MouseEvent,
    container: HTMLElement,
    targetMap: Map<string, QueriedTarget>,
  ): QueriedTarget | null {
    const svg =
      anchor instanceof SVGAElement
        ? anchor.ownerSVGElement
        : container.querySelector("svg");
    if (!svg) return null;

    const rect = svg.getBoundingClientRect();
    const vb = svg.viewBox?.baseVal;
    const vbWidth = vb && vb.width > 0 ? vb.width : rect.width || 1;
    const vbHeight = vb && vb.height > 0 ? vb.height : rect.height || 1;
    const scaleX = vbWidth / (rect.width || 1);
    const scaleY = vbHeight / (rect.height || 1);

    const clickXPt = (event.clientX - rect.left) * scaleX;
    const clickYPt = (event.clientY - rect.top) * scaleY;

    const singleSvg = container.querySelectorAll("svg").length <= 1;
    const pageHeightPt = singleSvg ? getPageHeightPt(svg) : 0;

    let bestRef: QueriedRef | null = null;
    let bestDist = Infinity;

    for (const ref of meta.refs) {
      const fx = ref.fromX;
      const fy = ref.fromY;
      if (fx == null || fy == null) continue;

      const refPage = typeof ref.fromPage === "number" ? ref.fromPage : 1;
      const refYPt = singleSvg ? (refPage - 1) * pageHeightPt + fy : fy;

      const dist = Math.hypot(clickXPt - fx, clickYPt - refYPt);
      if (dist < bestDist) {
        bestDist = dist;
        bestRef = ref;
      }
    }

    if (bestRef && bestDist < 150 && bestRef.target.type == "label")
      return targetMap.get(bestRef.target.label) ?? null;

    return null;
  }

  // Re-use the same renderer when switching notes
  let rendererPromise: Promise<ReturnType<typeof createTypstRenderer>> | null =
    null;
  function getRenderer() {
    if (!rendererPromise) {
      rendererPromise = (async () => {
        const renderer = createTypstRenderer();
        await renderer.init({
          getModule: () => "/wasm/typst_ts_renderer_bg.wasm",
        });
        return renderer;
      })();
    }
    return rendererPromise;
  }

  function rewriteNoteLinks(container: HTMLElement) {
    const prefix = "typst-note://";
    const anchors = container.querySelectorAll<SVGAElement | HTMLAnchorElement>(
      "a",
    );

    const targetMap = getTargetMap(meta.targets ?? []);

    for (const anchor of anchors) {
      const href =
        anchor.getAttribute("href") ?? anchor.getAttribute("xlink:href") ?? "";

      if (/^https?:\/\//i.test(href)) {
        anchor.setAttribute("target", "_blank");
        anchor.setAttribute("rel", "noopener noreferrer");
        continue;
      } else if (href.startsWith(prefix)) {
        const id = href.slice(prefix.length);
        const newHref = `/#/notes/${id}`;

        if (anchor.hasAttribute("href")) anchor.setAttribute("href", newHref);
        if (anchor.hasAttribute("xlink:href"))
          anchor.setAttribute("xlink:href", newHref);
        anchor.setAttribute("target", "_self");
      } else {
        anchor.setAttribute("href", "#");
        anchor.addEventListener("click", (event) => {
          if (!(event instanceof MouseEvent)) return;
          event.preventDefault();
          event.stopPropagation();

          const target = resolveClickedTarget(
            anchor,
            event,
            container,
            targetMap,
          );
          if (!target) return;

          scrollToTarget(target, container);
        });
      }
    }
  }

  async function fetchNoteMeta(id: string, view: ViewConfig) {
    const response = await fetch(
      `/api/notes/${id}?preview=${!view.printLayout}`,
    );
    const result = await response.json();
    meta = result as NoteMeta;
    console.log(meta);
  }

  async function fetchNote(
    id: string,
    doLoading = false,
    view: ViewConfig = viewConfig,
  ) {
    if (doLoading) loading = true;

    await fetchNoteMeta(id, view);

    const renderer = await getRenderer();
    const url = new URL(meta.vectorUrl, window.location.origin);
    url.searchParams.set("colorScheme", view.colorScheme);
    const res = await fetch(url.toString(), {
      cache: "no-store",
    });
    const vectorData = new Uint8Array(await res.arrayBuffer());

    const svg = await renderer.runWithSession(async (session) => {
      renderer.manipulateData({
        renderSession: session,
        action: "reset",
        data: vectorData,
      });
      return renderer.renderSvg({ renderSession: session });
    });

    previewContainer.innerHTML = svg;
    rewriteNoteLinks(previewContainer);

    loading = false;
  }

  onMount(() => {
    let source: EventSource | null = null;
    let closed = false;

    const connectSse = () => {
      if (closed) return;
      source?.close();
      source = new EventSource("/api/events");
      const onNoteUpdated = (event: MessageEvent<string>) => {
        try {
          const data = JSON.parse(event.data) as { id?: string };
          if (data.id == noteId) fetchNote(noteId);
        } catch {}
      };
      source.addEventListener("note-updated", onNoteUpdated);
    };

    const onVisibilityOrFocus = () => {
      if (document.visibilityState == "visible") {
        if (!source || source.readyState == EventSource.CLOSED) connectSse();
        fetchNote(noteId, false);
      }
    };

    connectSse();
    document.addEventListener("visibilitychange", onVisibilityOrFocus);
    window.addEventListener("focus", onVisibilityOrFocus);

    return () => {
      closed = true;
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.removeEventListener("focus", onVisibilityOrFocus);
      source?.close();
    };
  });

  $effect(() => {
    JSON.stringify(viewConfig); // Trigger update when anything in viewConfig changes
    fetchNote(noteId, true, viewConfig);
  });
</script>

<div>
  {#if loading}
    <div class="flex justify-center items-center h-full w-full absolute">
      <span class="loading loading-spinner loading-xl"></span>
    </div>
  {/if}

  <div class="drawer lg:drawer-open">
    <input id="outline" type="checkbox" class="drawer-toggle" />

    <div class="drawer-content">
      <div
        class="p-4 flex flex-row items-center sticky top-0 bg-base-100 shadow-md z-10"
        bind:this={headerElement}
      >
        <div class="flex-1 flex items-start gap-4">
          <span class="text-base-content/70">ID: {meta.id}</span>

          <div class="flex gap-2">
            {#each meta.tags as tag}
              <a
                class="badge badge-primary badge-soft font-bold hover:bg-primary/20 transition-colors"
                href="/#/tags/{tag}">#{tag}</a
              >
            {/each}
          </div>
        </div>

        <div class="flex items-end gap-4">
          <div class="tooltip tooltip-bottom" data-tip="Edit note">
            <a
              href="/#"
              target="_blank"
              rel="noopener noreferrer"
              onclick={async (e) => {
                e.preventDefault();
                await fetch(`/api/notes/${meta.id}/edit`, { method: "POST" });
              }}
              class="btn btn-soft btn-primary"><PencilLine size={16} /> Edit</a
            >
          </div>
          <div class="tooltip tooltip-bottom" data-tip="Export PDF">
            <a
              href={meta.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              class="btn btn-soft btn-primary"><Download size={16} /> PDF</a
            >
          </div>
        </div>
      </div>

      <div class="flex justify-center" class:hidden={loading}>
        <div
          bind:this={previewContainer}
          class="w-full max-w-5xl shadow-xl [&_svg]:block [&_svg]:w-full [&_svg]:h-auto"
        ></div>
      </div>
    </div>

    <div class="drawer-side w-80 shadow-lg">
      <label for="outline" class="drawer-overlay lg:hidden"></label>

      <div class="grid grid-rows-[2fr_1fr_1fr] h-full w-full">
        <ul class="menu bg-base-100 h-full w-full p-4 overflow-y-scroll pt-0">
          <div class="w-full">
            <li
              class="menu-title text-2xl text-base-content font-bold mb-2 sticky top-0 bg-base-100 z-10 pt-4"
            >
              Outline
            </li>

            {@render outlineBranch(outlineTree)}
          </div>
        </ul>

        <ul class="menu bg-base-100 h-full w-full p-4 overflow-y-scroll pt-0">
          <div class="w-full">
            <li
              class="menu-title text-2xl text-base-content font-bold mb-2 sticky top-0 bg-base-100 z-10 pt-4"
            >
              Links
            </li>

            {#if meta.links?.length > 0}
              {#each meta.links as link (link.link_id)}
                <li>
                  <a href="/#/notes/{link.note_id}">
                    <span>
                      {link.note_title}
                      <i class="text-base-content/70">({link.link_label})</i>
                    </span>
                  </a>
                </li>
              {/each}
            {:else}
              <li><a href="#link">No links found…</a></li>
            {/if}
          </div>
        </ul>

        <ul class="menu bg-base-100 h-full w-full p-4 overflow-y-scroll pt-0">
          <div class="w-full">
            <li
              class="menu-title text-2xl text-base-content font-bold mb-2 sticky top-0 bg-base-100 z-10 pt-4"
            >
              Backlinks
            </li>

            {#if meta.backlinks?.length > 0}
              {#each meta.backlinks as link (link.link_id)}
                <li>
                  <a href="/#/notes/{link.note_id}">
                    <span>
                      {link.note_title}
                      <i class="text-base-content/70">({link.link_label})</i>
                    </span>
                  </a>
                </li>
              {/each}
            {:else}
              <li><a href="#link">No backlinks found…</a></li>
            {/if}
          </div>
        </ul>
      </div>
    </div>
  </div>
</div>

{#snippet outlineBranch(nodes: OutlineNode[])}
  {#each nodes as node}
    <li>
      <a
        href="#heading"
        onclick={(e) => {
          e.preventDefault();
          scrollToHeading(node.heading);
        }}
      >
        {node.heading.title}
      </a>

      {#if node.children.length > 0}
        <ul>
          {@render outlineBranch(node.children)}
        </ul>
      {/if}
    </li>
  {/each}
{/snippet}
