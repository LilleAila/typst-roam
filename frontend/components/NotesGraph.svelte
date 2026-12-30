<script lang="ts">
  import { onMount } from "svelte";
  import ForceGraph from "force-graph";
  import { viewConfig } from "../lib/config.svelte";

  const LABEL_MIN_SCALE = 1.4;
  const LABEL_FULL_SCALE = 2.4;
  const LABEL_BASE_PX = 16;

  interface GraphNode {
    id: string;
    title: string;
    file_path: string;
    backlinkCount: number;
    tags: (string | null)[];
  }

  interface GraphLink {
    id: number;
    source: string;
    target: string;
    label: string | null;
  }

  interface GraphResponse {
    nodes: GraphNode[];
    links: GraphLink[];
  }

  type PositionedNode = GraphNode & { x?: number; y?: number };

  let graphContainer: HTMLDivElement;

  interface GraphPalette {
    node: string;
    nodeHover: string;
    link: string;
    label: string;
    labelBg: string;
  }

  function getColors(el: HTMLElement) {
    const styles = getComputedStyle(el);
    return {
      node: styles.getPropertyValue("--color-primary"),
      nodeHover: styles.getPropertyValue("--color-secondary"),
      link: styles.getPropertyValue("--color-base-300"),
      label: styles.getPropertyValue("--color-base-content"),
      labelBg: styles.getPropertyValue("--color-base-200"),
    };
  }

  let palette: GraphPalette;
  $effect(() => {
    viewConfig.colorScheme;
    palette = getColors(graphContainer);
  });

  onMount(() => {
    let graph: ForceGraph;
    let resizeObserver: ResizeObserver;

    // hack because svelte doesn't like async lol
    (async () => {
      palette = getColors(graphContainer);

      const response = await fetch("/api/graph");
      if (!response.ok) return;
      const data = (await response.json()) as GraphResponse;

      const nodesById = new Map<string, GraphNode>();
      for (const n of data.nodes) nodesById.set(n.id, n);

      const links = data.links.filter(
        (l) =>
          nodesById.has(String(l.source)) && nodesById.has(String(l.target)),
      );

      let hoveredId: string | null = null;

      const getRadius = (node: GraphNode) =>
        4 + Math.sqrt(node.backlinkCount) * 2.5;

      graph = new ForceGraph(graphContainer)
        .nodeId("id")
        // .nodeLabel((node) => (node as GraphNode).title)
        .nodeVal((node) => {
          const r = getRadius(node as GraphNode);
          return r * r;
        })
        // .linkLabel((link) => (link as GraphLink).label ?? "")
        .linkColor(() => palette.link)
        .onNodeHover((node) => {
          hoveredId = node ? (node as GraphNode).id : null;
          graphContainer.style.cursor = node ? "pointer" : "default";
        })
        .onNodeClick((node) => {
          const n = node as GraphNode;
          window.location.hash = `/notes/${encodeURIComponent(n.id)}`;
        })
        .nodeCanvasObject((node, ctx, globalScale) => {
          const n = node as PositionedNode;
          if (n.x == null || n.y == null) return;

          const radius = getRadius(n);
          const isHovered = hoveredId == n.id;

          ctx.beginPath();
          ctx.arc(n.x, n.y, radius, 0, 2 * Math.PI, false);
          ctx.fillStyle = isHovered ? palette.nodeHover : palette.node;
          ctx.fill();

          const zoomAlpha = Math.min(
            1,
            Math.max(
              0,
              (globalScale - LABEL_MIN_SCALE) /
                (LABEL_FULL_SCALE - LABEL_MIN_SCALE),
            ),
          );
          const alpha = isHovered ? 1 : zoomAlpha;
          if (alpha <= 0.02 || !n.title) return;

          const fontSize = LABEL_BASE_PX / Math.max(globalScale, 0.5);
          const paddingX = fontSize * 0.45;
          const paddingY = fontSize * 0.22;
          const gap = 4 / Math.max(globalScale, 0.5);

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.font = `500 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";

          const textWidth = ctx.measureText(n.title).width;
          const boxWidth = textWidth + paddingX * 2;
          const boxHeight = fontSize + paddingY * 2;
          const boxX = n.x - boxWidth / 2;
          const bottomY = n.y - radius - gap;
          const boxY = bottomY - boxHeight;

          ctx.fillStyle = palette.labelBg;
          ctx.beginPath();
          ctx.roundRect(boxX, boxY, boxWidth, boxHeight, fontSize * 0.35);
          ctx.fill();

          ctx.fillStyle = palette.label;
          ctx.fillText(n.title, n.x, bottomY - paddingY * 0.5);
          ctx.restore();
        })
        .graphData({
          nodes: data.nodes,
          links,
        });

      graph.d3Force("charge")?.strength(-120).distanceMin(20).distanceMax(350);
      graph.d3Force("link")?.distance(90).strength(0.15);
      graph.d3Force("center")?.strength(0.08);

      // Performance enhancements
      graph
        .autoPauseRedraw(false)
        .d3VelocityDecay(0.65)
        .d3AlphaDecay(0.05)
        .d3AlphaMin(0.02)
        .onNodeDrag((_node) => {
          graph.d3ReheatSimulation();
        })
        .onNodeDragEnd((_node) => {
          graph.d3ReheatSimulation();
        });

      // Resize to parent container size
      const syncSize = () => {
        const { clientWidth, clientHeight } = graphContainer;
        if (clientWidth > 0 && clientHeight > 0) {
          graph.width(clientWidth).height(clientHeight);
        }
      };
      graph
        .width(graphContainer.clientWidth || 300)
        .height(graphContainer.clientHeight || 150);
      resizeObserver = new ResizeObserver(syncSize);
      resizeObserver.observe(graphContainer);
      syncSize();
    })();

    return () => {
      resizeObserver.disconnect();
      graph._destructor?.();
    };
  });
</script>

<div bind:this={graphContainer} class="w-full h-full text-base-content"></div>
