<script lang="ts">
  import { onMount } from "svelte";
  import { errorText, pageName, pageStore } from "./api";
  import { mountCanvas, type CanvasState, type PageCanvasHandle } from "./canvas";
  import { rememberOpened, views } from "./library.svelte";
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
  }
  let { path, content, version, onPath, onStatus, onGone }: Props = $props();

  let host: HTMLDivElement;
  let canvas = $state.raw<PageCanvasHandle>();
  let drawing = $state<CanvasState>({ tool: "selection", stroke: "" });
  let session: PageSession | undefined;
  let failureShown = false;
  const VIEW_SETTLE_MS = 300;

  onMount(() => {
    let rememberView = () => {};
    let viewTimer: ReturnType<typeof setTimeout> | undefined;
    const unmount = mountCanvas(host, content, views.get(path), {
      onReady(ready) {
        canvas = ready;
        session = new PageSession({ path, version }, ready, pageStore, {
          onStatus(status, error) {
            onStatus(status);
            if (status === "failed" && !failureShown) toast(`Couldn't save this page: ${errorText(error)}`, "error", 8000);
            failureShown = status === "failed";
          },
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
        rememberView = () => views.set(session?.path ?? path, next);
        clearTimeout(viewTimer);
        viewTimer = setTimeout(rememberView, VIEW_SETTLE_MS);
      },
    });
    rememberOpened(path);
    const saveSoon = () => void flush();
    window.addEventListener("blur", saveSoon);
    return () => {
      window.removeEventListener("blur", saveSoon);
      clearTimeout(viewTimer);
      rememberView();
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
</script>

<div class="page">
  <div class="page-canvas" bind:this={host}></div>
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
</style>
