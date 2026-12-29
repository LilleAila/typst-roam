<script lang="ts">
  import { onMount } from "svelte";
  import ForceGraph from "force-graph";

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

  let graphContainer: HTMLDivElement;

  onMount(async () => {
    const response = await fetch("/api/graph");
    const data = (await response.json()) as GraphResponse;

    const nodesById = new Map<string, GraphNode>();
    for (const n of data.nodes) nodesById.set(n.id, n);

    const links = data.links.filter(
      (l) => nodesById.has(String(l.source)) && nodesById.has(String(l.target)),
    );

    const instance = new ForceGraph(graphContainer)
      .nodeId("id")
      .nodeLabel((node) => (node as GraphNode).title)
      .linkLabel((link) => (link as GraphLink).label ?? "")
      .graphData({
        nodes: data.nodes,
        links,
      });
  });
</script>

<div bind:this={graphContainer}></div>
