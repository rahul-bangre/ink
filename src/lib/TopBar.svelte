<script lang="ts">
  import { LayoutGrid, Share } from "@lucide/svelte";
  import type { Notebook } from "./api";
  import { bandOf, label } from "./library.svelte";
  import type { SaveStatus } from "./session";

  interface Props {
    notebooks: Notebook[];
    current: string;
    status: SaveStatus;
    onOpen: (notebook: Notebook) => void;
    onMenu: (event: MouseEvent, notebook: Notebook) => void;
    onShelf: () => void;
    onExport: (event: MouseEvent) => void;
  }
  let { notebooks, current, status, onOpen, onMenu, onShelf, onExport }: Props = $props();

  const statusText: Record<SaveStatus, string> = { saved: "Saved", saving: "Saving…", failed: "Not saved" };
</script>

<header class="ui" data-tauri-drag-region>
  <div class="tabs" data-tauri-drag-region>
    {#each notebooks as notebook (notebook.path)}
      <button
        class="tab"
        class:active={notebook.path === current}
        aria-current={notebook.path === current ? "true" : undefined}
        style="--band: {bandOf(notebook.path)}"
        onclick={() => onOpen(notebook)}
        oncontextmenu={(event) => onMenu(event, notebook)}
      >
        <span class="band"></span><span class="ellipsis">{label(notebook.path)}</span>
      </button>
    {/each}
  </div>
  <span class="status" class:failed={status === "failed"} role="status">{statusText[status]}</span>
  <button class="icon" aria-label="Notebooks" title="Notebooks (⇧⌘O)" onclick={onShelf}><LayoutGrid size={18} strokeWidth={1.9} /></button>
  <button class="icon" aria-label="Export" title="Export" onclick={onExport}><Share size={18} strokeWidth={1.9} /></button>
</header>

<style>
  header {
    height: 56px;
    flex: none;
    padding: 0 16px 0 92px;
    display: flex;
    align-items: flex-end;
    gap: 4px;
    background: var(--frame);
  }
  .tabs {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 4px;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .tab {
    height: 44px;
    max-width: 240px;
    flex: none;
    padding: 0 18px;
    border-radius: 8px 8px 0 0;
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--text-2);
  }
  .tab:hover {
    color: var(--text);
  }
  .tab.active {
    background: var(--canvas);
    color: var(--text);
    font-weight: 600;
  }
  .status {
    height: 44px;
    padding: 0 8px;
    line-height: 44px;
    color: var(--text-2);
    pointer-events: none;
  }
  .status.failed {
    color: var(--err);
  }
  .icon {
    width: 40px;
    height: 44px;
    display: grid;
    place-items: center;
    border-radius: 7px;
  }
  .icon:hover {
    background: var(--hover);
  }
</style>
