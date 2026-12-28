<script lang="ts">
  import Canvas from "./lib/Canvas.svelte";
</script>

<header data-tauri-drag-region>
  <span class="title">Untitled</span>
</header>
<main>
  <Canvas />
</main>

<style>
  header {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 44px;
    flex: none;
    background: var(--bg-side);
    border-bottom: 1px solid var(--line);
  }
  .title {
    font-weight: 600;
    pointer-events: none;
  }
  main {
    flex: 1;
    min-height: 0;
  }
</style>
