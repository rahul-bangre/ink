<script module lang="ts">
  import { api, type Page } from "./api";
  import { thumbnail } from "./canvas";

  interface Rendered {
    modified: number;
    url: string | null;
  }
  const rendered = new Map<string, Rendered>();
  let queue: Promise<unknown> = Promise.resolve();

  function render(page: Page): Promise<Rendered | undefined> {
    const job = queue.then(async () => {
      const cached = rendered.get(page.path);
      if (cached?.modified === page.modified) return cached;
      const outcome = await api.readPage(page.path);
      if (outcome.status !== "changed") return undefined;
      const fresh = { modified: page.modified, url: await thumbnail(outcome.content) };
      if (cached?.url) URL.revokeObjectURL(cached.url);
      rendered.set(page.path, fresh);
      return fresh;
    });
    queue = job.catch(() => {});
    return job;
  }
</script>

<script lang="ts">
  const REDRAW_DELAY_MS = 1200;

  let { page }: { page: Page } = $props();
  let url = $state<string | null>(null);

  $effect(() => {
    const { path, name, modified } = page;
    const earlier = rendered.get(path);
    url = earlier?.url ?? null;
    if (earlier?.modified === modified) return;
    let current = true;
    const timer = setTimeout(
      async () => {
        const fresh = await render({ path, name, modified }).catch(() => undefined);
        if (current && fresh) url = fresh.url;
      },
      earlier ? REDRAW_DELAY_MS : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  });
</script>

{#if url}<img src={url} alt="" draggable="false" />{/if}

<style>
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    filter: var(--drawing-filter);
  }
</style>
