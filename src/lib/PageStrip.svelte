<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import type { Page } from "./api";
  import Thumbnail from "./Thumbnail.svelte";

  interface Props {
    pages: Page[];
    current: string;
    onOpen: (path: string) => void;
    onNew: () => void;
    onMenu: (event: MouseEvent, page: Page) => void;
    onRename: (page: Page) => void;
  }
  let { pages, current, onOpen, onNew, onMenu, onRename }: Props = $props();

  function keepInView(button: HTMLElement, isCurrent: boolean) {
    const update = (isCurrent: boolean) => {
      if (isCurrent) button.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    update(isCurrent);
    return { update };
  }
</script>

<nav class="strip panel ui" aria-label="Pages">
  <div class="pages">
    {#each pages as page (page.path)}
      <button
        class="page"
        class:current={page.path === current}
        aria-label={page.name}
        aria-current={page.path === current ? "page" : undefined}
        title={page.name}
        use:keepInView={page.path === current}
        onclick={() => onOpen(page.path)}
        ondblclick={() => onRename(page)}
        oncontextmenu={(event) => onMenu(event, page)}
      >
        <span class="thumbnail"><Thumbnail {page} /></span>
        <span class="name ellipsis">{page.name}</span>
      </button>
    {/each}
  </div>
  <button class="new" aria-label="New page" title="New page (⌘N)" onclick={onNew}><Plus size={20} strokeWidth={2} /></button>
</nav>

<style>
  .strip {
    position: absolute;
    left: 50%;
    bottom: 16px;
    transform: translateX(-50%);
    max-width: calc(100% - 200px);
    padding: 6px;
    display: flex;
    z-index: 5;
  }
  .pages {
    display: flex;
    gap: 8px;
    padding: 2px;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .page {
    width: 104px;
    flex: none;
    color: var(--text-2);
  }
  .thumbnail {
    display: block;
    height: 68px;
    padding: 5px;
    border-radius: 5px;
    background: var(--canvas);
  }
  .name {
    display: block;
    margin-top: 4px;
    font-size: 12px;
    line-height: 16px;
    text-align: center;
  }
  .page.current {
    color: var(--text);
  }
  .page.current .thumbnail {
    box-shadow: 0 0 0 2px var(--band);
  }
  .new {
    width: 48px;
    flex: none;
    display: grid;
    place-items: center;
    border-radius: 7px;
  }
  .new:hover {
    background: var(--hover);
  }
</style>
