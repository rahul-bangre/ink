<script lang="ts">
  import { Plus, Search } from "@lucide/svelte";
  import { api, errorText, notebookOf, type Notebook, type Page } from "./api";
  import { allPages, bandOf, label, lastOpenedPages, lastPageOf, library } from "./library.svelte";
  import Thumbnail from "./Thumbnail.svelte";
  import { toast } from "./ui.svelte";

  const SEARCH_DELAY_MS = 120;
  const LAST_OPENED_SHOWN = 5;

  interface Props {
    searching: boolean;
    onOpen: (path: string) => void;
    onOpenNotebook: (notebook: Notebook) => void;
    onNewNotebook: () => void;
    onMenu: (event: MouseEvent, notebook: Notebook) => void;
  }
  let { searching, onOpen, onOpenNotebook, onNewNotebook, onMenu }: Props = $props();

  let query = $state("");
  let matches = $state.raw<Page[] | null>(null);
  let input: HTMLInputElement;
  const recent = $derived(lastOpenedPages().slice(0, LAST_OPENED_SHOWN));

  export function focusSearch() {
    input.focus();
    input.select();
  }

  $effect(() => {
    if (searching) focusSearch();
  });

  $effect(() => {
    const wanted = query.trim();
    const pages = allPages();
    if (!wanted) {
      matches = null;
      return;
    }
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const paths = new Set(await api.searchPages(wanted));
        if (current) matches = pages.filter((page) => paths.has(page.path));
      } catch (error) {
        toast(`Search failed: ${errorText(error)}`, "error");
      }
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  });

  const count = (pages: number) => `${pages} ${pages === 1 ? "page" : "pages"}`;
</script>

<div class="desk ui">
  <header data-tauri-drag-region>
    <label class="search">
      <Search size={18} strokeWidth={1.9} aria-hidden="true" />
      <input
        bind:this={input}
        bind:value={query}
        aria-label="Search every page"
        placeholder="Search every page"
        spellcheck="false"
        onkeydown={(e) => {
          if (e.key === "Escape") query = "";
          if (e.key === "Enter" && matches?.length) onOpen(matches[0].path);
        }}
      />
    </label>
    <button class="primary" onclick={onNewNotebook}><Plus size={18} strokeWidth={2} aria-hidden="true" />New notebook</button>
  </header>

  <div class="content">
    {#if matches}
      <h1>{matches.length ? count(matches.length) : "Nothing found"}</h1>
      <div class="results">
        {#each matches as page (page.path)}
          <button class="result" style="--band: {bandOf(notebookOf(page.path))}" onclick={() => onOpen(page.path)}>
            <span class="preview"><Thumbnail {page} /></span>
            <span class="name"><span class="band"></span><span class="ellipsis">{page.name}</span></span>
            <span class="where ellipsis">{label(notebookOf(page.path))}</span>
          </button>
        {/each}
      </div>
    {:else}
      <h1>Notebooks</h1>
      {#if library.notebooks.length}
        <div class="covers">
          {#each library.notebooks as notebook (notebook.path)}
            {@const page = lastPageOf(notebook)}
            <button
              class="cover"
              style="--band: {bandOf(notebook.path)}"
              onclick={() => onOpenNotebook(notebook)}
              oncontextmenu={(event) => onMenu(event, notebook)}
            >
              <span class="ribbon"></span>
              <h2>{label(notebook.path)}</h2>
              <span class="foot">
                <span class="drawing">{#if page}<Thumbnail {page} />{/if}</span>
                <span class="count">{count(notebook.pages.length)}</span>
              </span>
            </button>
          {/each}
        </div>
      {:else if library.loaded}
        <p class="empty">Make a notebook to start drawing. Its pages are saved in Documents › Drawings.</p>
      {/if}
      {#if recent.length}
        <div class="recent">
          <span class="where">Last opened</span>
          {#each recent as page (page.path)}
            <button style="--band: {bandOf(notebookOf(page.path))}" onclick={() => onOpen(page.path)}>
              <span class="band"></span><span class="ellipsis">{page.name}</span>
            </button>
          {/each}
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .desk {
    height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--desk);
  }
  header {
    height: 60px;
    flex: none;
    padding: 0 20px;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 12px;
  }
  .search {
    width: 300px;
    height: 40px;
    padding: 0 14px;
    display: flex;
    align-items: center;
    gap: 10px;
    border-radius: 8px;
    background: var(--cover);
    color: var(--text-2-desk);
  }
  .search:focus-within {
    box-shadow: 0 0 0 1px var(--text-2);
  }
  .search input {
    flex: 1;
    min-width: 0;
  }
  .search input:not(:placeholder-shown) {
    color: var(--text);
  }
  .desk .primary {
    height: 40px;
    padding: 0 16px;
    display: flex;
    align-items: center;
    gap: 8px;
    border-radius: 8px;
    background: var(--text);
    color: var(--canvas);
    font-weight: 600;
  }
  .content {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 24px 56px 44px;
    display: flex;
    flex-direction: column;
    gap: 40px;
  }
  h1 {
    font: 700 34px/40px var(--font-ui);
    letter-spacing: -1px;
  }
  .covers {
    flex: 1 0 auto;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-content: center;
    gap: 40px;
  }
  .desk .cover {
    position: relative;
    height: 470px;
    padding: 32px 76px 32px 40px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    border-radius: 6px 18px 18px 6px;
    background: var(--cover);
    box-shadow: inset 10px 0 0 var(--spine), 0 0 0 1px var(--line-strong), 0 18px 40px rgba(0, 0, 0, 0.35);
  }
  .desk .cover:focus-visible {
    outline-offset: 4px;
  }
  .ribbon {
    position: absolute;
    right: 40px;
    top: 0;
    bottom: 0;
    width: 14px;
    background: var(--band);
  }
  h2 {
    font: 700 40px/44px var(--font-ui);
    letter-spacing: -1.2px;
    overflow-wrap: anywhere;
    max-height: 176px;
    overflow: hidden;
  }
  .foot {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .drawing {
    height: 170px;
  }
  .count {
    color: var(--text-2);
  }
  .where,
  .empty {
    color: var(--text-2-desk);
  }
  .recent {
    display: flex;
    align-items: center;
    gap: 28px;
    border-top: 1px solid var(--line-strong);
    padding-top: 20px;
  }
  .recent .where {
    flex: none;
  }
  .recent button {
    min-width: 0;
    height: 44px;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .results {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 28px 24px;
  }
  .result {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .preview {
    height: 146px;
    padding: 10px;
    margin-bottom: 4px;
    border-radius: 8px;
    background: var(--canvas);
    box-shadow: 0 0 0 1px var(--line-strong);
  }
  .result:hover .preview {
    box-shadow: 0 0 0 2px var(--band);
  }
  .name {
    display: flex;
    align-items: center;
    gap: 10px;
  }
</style>
