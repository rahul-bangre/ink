<script lang="ts">
  import { onMount } from "svelte";
  import { errorText, pageName, pageStore } from "./api";
  import { mountCanvas, type CanvasState, type PageCanvasHandle } from "./canvas";
  import { rememberOpened, views, type View } from "./library.svelte";
  import Palette from "./Palette.svelte";
  import { PageSession, type SaveStatus } from "./session";
  import { toast } from "./ui.svelte";

  interface Props {
    path: string;
    content: string;
    version: string;
    onPath: (path: string) => void;
    onStatus: (status: SaveStatus) => void;
    onGone: () => void;
    onRename: (name: string) => void;
  }
  let { path, content, version, onPath, onStatus, onGone, onRename }: Props = $props();

  let host: HTMLDivElement;
  let canvas = $state.raw<PageCanvasHandle>();
  let drawing = $state<CanvasState>({ tool: "selection", stroke: "" });
  let view = $state.raw<View>();
  let renaming = $state(false);
  let session: PageSession | undefined;
  let failureShown = false;

  onMount(() => {
    const unmount = mountCanvas(host, content, views.get(path), {
      onReady(ready) {
        canvas = ready;
        session = new PageSession({ path, version }, ready, pageStore, {
          onStatus(status, error) {
            onStatus(status);
            if (status === "failed" && !failureShown) toast(`Couldn't save this page: ${errorText(error)}`, "error", 8000);
            failureShown = status === "failed";
          },
          onReloaded: () => toast("Updated with changes made outside ink"),
          onKeptBoth(original, mine) {
            onPath(mine);
            const why = original === mine ? "This page was deleted outside ink, so ink saved it again" : `“${pageName(original)}” changed outside ink. Your version is now “${pageName(mine)}”`;
            toast(why, "plain", 9000);
          },
          onGone,
        });
      },
      onEdited: () => session?.edited(),
      onState: (state) => (drawing = state),
      onView(next) {
        view = next;
        views.set(session?.path ?? path, next);
      },
    });
    rememberOpened(path);
    const saveSoon = () => void flush();
    window.addEventListener("blur", saveSoon);
    return () => {
      window.removeEventListener("blur", saveSoon);
      unmount();
    };
  });

  export async function flush() {
    return (await session?.flush()) ?? true;
  }
  export async function leave() {
    canvas?.finishTyping();
    return (await session?.close()) ?? true;
  }
  export async function checkDisk() {
    await session?.checkDisk();
  }
  export async function relocate(move: (path: string) => Promise<string>) {
    canvas?.finishTyping();
    return (await session?.relocate(move)) ?? false;
  }
  export async function discard(remove: (path: string) => Promise<void>) {
    await session?.discard(remove);
  }
  export function currentContent() {
    canvas?.finishTyping();
    return canvas?.content();
  }

  function finishRename(input: HTMLInputElement, keep: boolean) {
    if (!renaming) return;
    renaming = false;
    const name = input.value.trim();
    if (keep && name && name !== pageName(path)) onRename(name);
  }

  function focusAndSelect(input: HTMLInputElement) {
    input.focus();
    input.select();
  }
</script>

<div class="page">
  <div class="page-canvas" bind:this={host}></div>
  {#if view}
    <div class="title ui" style="transform: translate({(view.title.x + view.scrollX) * view.zoom}px, {(view.title.y + view.scrollY) * view.zoom}px) scale({view.zoom})">
      {#if renaming}
        <input
          aria-label="Page name"
          value={pageName(path)}
          use:focusAndSelect
          onblur={(e) => finishRename(e.currentTarget, true)}
          onkeydown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") finishRename(e.currentTarget, true);
            if (e.key === "Escape") finishRename(e.currentTarget, false);
          }}
        />
      {:else}
        <button title="Rename" onclick={() => (renaming = true)}><h1>{pageName(path)}</h1></button>
      {/if}
    </div>
  {/if}
  {#if canvas}
    <Palette {canvas} {drawing} />
  {/if}
</div>

<style>
  .page {
    position: absolute;
    inset: 0;
    overflow: hidden;
    background: var(--canvas);
  }
  .page-canvas {
    height: 100%;
    line-height: normal;
    font-weight: 400;
  }
  .title {
    position: absolute;
    left: 0;
    top: 0;
    transform-origin: 0 0;
    z-index: 3;
    font: 700 30px/36px var(--font-ui);
    letter-spacing: -0.7px;
  }
  h1 {
    font: inherit;
    white-space: nowrap;
  }
  .title input {
    width: 560px;
    border-bottom: 2px solid var(--band);
  }
</style>
