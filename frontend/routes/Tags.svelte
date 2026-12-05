<script lang="ts">
  interface Props {
    params: { id: string };
  }
  let { params }: Props = $props();
  const tagId = $derived(params.id);
</script>

<div class="p-4">
  {tagId}
</div>
