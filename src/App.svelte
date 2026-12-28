<script lang="ts">
  import { listen } from "@tauri-apps/api/event";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { ask, save as chooseFile } from "@tauri-apps/plugin-dialog";
  import { onMount, tick } from "svelte";
  import { api, EMPTY_DRAWING, errorText, notebookOf, pageName, type Notebook, type Page } from "./lib/api";
  import { bandStyle, exportDrawing, parseDrawing, type ExportFormat } from "./lib/canvas";
  import { bandOf, label, lastPageOf, library, notebookMoved, pageMoved, refresh, show } from "./lib/library.svelte";
  import NamePrompt from "./lib/NamePrompt.svelte";
  import Overlays from "./lib/Overlays.svelte";
  import PageStrip from "./lib/PageStrip.svelte";
  import PageView from "./lib/PageView.svelte";
  import type { SaveStatus } from "./lib/session";
  import Shelf from "./lib/Shelf.svelte";
  import TopBar from "./lib/TopBar.svelte";
  import { openMenu, toast, type MenuEntry } from "./lib/ui.svelte";

  interface OpenPage {
    id: number;
    path: string;
    content: string;
    version: string;
  }

  let open = $state.raw<OpenPage | null>(null);
  let path = $state("");
  let status = $state<SaveStatus>("saved");
  let searching = $state(false);
  let prompt = $state.raw<{ title: string; initial: string; action: string; submit: (name: string) => void } | null>(null);
  let pageView = $state<PageView>();
  let shelf = $state<Shelf>();
  let nextId = 1;
  let working: Promise<unknown> = Promise.resolve();

  const notebook = $derived(library.notebooks.find((n) => n.path === notebookOf(path)));
  const pages = $derived(notebook?.pages ?? []);

  function run(job: () => Promise<void>): Promise<void> {
    const next = working.then(job).catch((error) => toast(errorText(error), "error", 6000));
    working = next;
    return next;
  }

  async function leavePage(): Promise<boolean> {
    if (!pageView || (await pageView.leave())) return true;
    toast("This page couldn't be saved, so ink kept it open", "error", 6000);
    return false;
  }

  async function goToPage(target: string) {
    if (open && target === path) return;
    const page = await api.readPage(target);
    if (page.status !== "changed") {
      await refresh();
      throw new Error(`“${pageName(target)}” is no longer there`);
    }
    try {
      parseDrawing(page.content);
    } catch {
      throw new Error(`“${pageName(target)}” can't be read as a drawing. The file hasn't been changed`);
    }
    if (!(await leavePage())) return;
    open = { id: nextId++, path: target, content: page.content, version: page.version };
    path = target;
    status = "saved";
    await tick();
  }

  async function goToShelf(withSearch: boolean) {
    if (!(await leavePage())) return;
    open = null;
    searching = withSearch;
    await refresh();
    await tick();
    if (withSearch) shelf?.focusSearch();
  }

  async function addPage(target: string) {
    const created = await api.createPage(target, "Untitled", EMPTY_DRAWING);
    await refresh();
    await goToPage(created.path);
  }

  const openPage = (target: string) => run(() => goToPage(target));
  const showShelf = (withSearch = false) => run(() => goToShelf(withSearch));
  const newPage = () => (open ? run(() => addPage(notebookOf(path))) : askForNotebook());

  function openNotebook(target: Notebook) {
    if (open && target.path === notebookOf(path)) return;
    const page = lastPageOf(target);
    void (page ? openPage(page.path) : run(() => addPage(target.path)));
  }

  function step(by: number) {
    const target = pages[pages.findIndex((page) => page.path === path) + by];
    if (open && target) void openPage(target.path);
  }

  function askName(title: string, initial: string, action: string, submit: (name: string) => Promise<void>) {
    prompt = {
      title,
      initial,
      action,
      submit(name) {
        prompt = null;
        void run(() => submit(name));
      },
    };
  }

  function askForNotebook() {
    askName("New notebook", "", "Create", async (name) => {
      const created = await api.createNotebook(name);
      await refresh();
      await addPage(created);
    });
  }

  async function relocatePage(from: string, move: (path: string) => Promise<string>) {
    let to = from;
    const track = async (path: string) => (to = await move(path));
    if (open && from === path) {
      if (!(await pageView?.relocate(track))) throw new Error("This page couldn't be saved, so it wasn't moved");
      pageMoved(from, to);
      path = to;
    } else {
      await track(from);
      pageMoved(from, to);
    }
    await refresh();
  }

  const renamePage = (from: string, name: string) =>
    run(() => relocatePage(from, (path) => api.renamePage(path, name)));

  async function renameNotebook(from: string, name: string) {
    let to = from;
    const move = async () => (to = await api.renameNotebook(from, name));
    if (open && notebookOf(path) === from) {
      const page = path;
      const saved = await pageView?.relocate(async () => `${await move()}/${pageName(page)}.excalidraw`);
      if (!saved) throw new Error("The open page couldn't be saved, so the notebook wasn't renamed");
      notebookMoved(from, to);
      path = `${to}/${pageName(page)}.excalidraw`;
    } else {
      await move();
      notebookMoved(from, to);
    }
    await refresh();
  }

  async function trashPage(target: string) {
    if (!open || target !== path) {
      await api.trash(target);
      return refresh();
    }
    const at = pages.findIndex((page) => page.path === target);
    const neighbour = pages[at + 1] ?? pages[at - 1];
    await pageView?.discard(api.trash);
    await afterPageClosed(neighbour?.path);
  }

  async function afterPageClosed(neighbour?: string) {
    await refresh();
    if (neighbour) return goToPage(neighbour);
    await goToShelf(false);
  }

  async function trashNotebook(target: Notebook) {
    const isOpen = open && notebookOf(path) === target.path;
    if (isOpen) await pageView?.discard(() => api.trash(target.path));
    else await api.trash(target.path);
    if (isOpen) await goToShelf(false);
    else await refresh();
  }

  function pageMenu(event: MouseEvent, page: Page) {
    const elsewhere = library.notebooks.filter((n) => n.path !== notebookOf(page.path));
    const moves: MenuEntry[] = elsewhere.map((n) => ({
      label: `Move to ${label(n.path)}`,
      action: () => void run(() => relocatePage(page.path, (path) => api.movePage(path, n.path))),
    }));
    openMenu(event, [
      { label: "Rename…", action: () => askName("Rename page", page.name, "Rename", (name) => relocatePage(page.path, (path) => api.renamePage(path, name))) },
      ...moves,
      { label: "Show in Finder", action: () => void run(() => api.reveal(page.path)) },
      "sep",
      { label: "Move to Trash", danger: true, action: () => void run(() => trashPage(page.path)) },
    ]);
  }

  function notebookMenu(event: MouseEvent, target: Notebook) {
    if (!target.path) {
      openMenu(event, [{ label: "New page", action: () => void run(() => addPage("")) }]);
      return;
    }
    openMenu(event, [
      { label: "New page", action: () => void run(() => addPage(target.path)) },
      { label: "Rename…", action: () => askName("Rename notebook", pageName(target.path), "Rename", (name) => renameNotebook(target.path, name)) },
      { label: "Show in Finder", action: () => void run(() => api.reveal(target.path)) },
      "sep",
      { label: "Move to Trash", danger: true, action: () => void run(() => trashNotebook(target)) },
    ]);
  }

  async function exportPage(format: ExportFormat) {
    const content = pageView?.currentContent();
    if (!content) return;
    if (!parseDrawing(content).elements.length) throw new Error("There's nothing on this page to export yet");
    const target = await chooseFile({ defaultPath: `${pageName(path)}.${format}`, filters: [{ name: format.toUpperCase(), extensions: [format] }] });
    if (!target) return;
    await api.exportFile(target, await exportDrawing(content, format));
    toast(`Exported ${pageName(target)}`);
  }

  function exportMenu(event: MouseEvent) {
    openMenu(event, [
      { label: "Export as PNG…", action: () => void run(() => exportPage("png")) },
      { label: "Export as SVG…", action: () => void run(() => exportPage("svg")) },
    ]);
  }

  async function quit() {
    const saved = !pageView || (await pageView.flush());
    const leave = saved || (await ask("ink couldn't save the open page. Quit and lose its latest strokes?", { title: "ink", kind: "warning" }));
    if (leave) await api.quit();
  }

  const commands: Record<string, () => void> = {
    "new-page": newPage,
    "new-notebook": askForNotebook,
    save: () => void pageView?.flush(),
    notebooks: () => void showShelf(),
    search: () => void showShelf(true),
    "previous-page": () => step(-1),
    "next-page": () => step(1),
    quit: () => void quit(),
  };

  const shortcuts: Record<string, string> = {
    "n": "new-page",
    "shift+n": "new-notebook",
    "s": "save",
    "shift+o": "notebooks",
    "p": "search",
    "alt+arrowleft": "previous-page",
    "alt+arrowright": "next-page",
    "q": "quit",
  };

  function onKeydown(event: KeyboardEvent) {
    if (!event.metaKey || event.ctrlKey) return;
    const keys = [event.shiftKey && "shift", event.altKey && "alt", event.key.toLowerCase()].filter(Boolean).join("+");
    const command = shortcuts[keys];
    if (!command) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) commands[command]();
  }

  async function onDiskChange() {
    try {
      await refresh();
      await pageView?.checkDisk();
    } catch (error) {
      toast(`Couldn't read the drawings folder: ${errorText(error)}`, "error", 6000);
    }
  }

  onMount(() => {
    void run(async () => show(await api.openLibrary()));
    const listeners = [
      listen("library-change", onDiskChange),
      listen<string>("menu", ({ payload }) => commands[payload]?.()),
      getCurrentWindow().onCloseRequested(async (event) => {
        event.preventDefault();
        await quit();
      }),
    ];
    return () => listeners.forEach((listener) => void listener.then((stop) => stop()));
  });
</script>

<svelte:window onkeydowncapture={onKeydown} onfocus={onDiskChange} />

{#if open}
  <TopBar
    notebooks={library.notebooks}
    current={notebookOf(path)}
    {status}
    onOpen={openNotebook}
    onMenu={notebookMenu}
    onShelf={() => showShelf()}
    onExport={exportMenu}
  />
  <main style={bandStyle(bandOf(notebookOf(path)))}>
    {#key open.id}
      <PageView
        bind:this={pageView}
        {path}
        content={open.content}
        version={open.version}
        onPath={(next) => {
          path = next;
          void refresh();
        }}
        onStatus={(next) => (status = next)}
        onGone={() => {
          toast(`“${pageName(path)}” was moved or deleted outside ink`);
          void run(() => afterPageClosed());
        }}
        onRename={(name) => renamePage(path, name)}
      />
    {/key}
    <PageStrip {pages} current={path} onOpen={openPage} onNew={newPage} onMenu={pageMenu} />
  </main>
{:else}
  <Shelf
    bind:this={shelf}
    {searching}
    onOpen={openPage}
    onOpenNotebook={openNotebook}
    onNewNotebook={askForNotebook}
    onMenu={notebookMenu}
  />
{/if}
{#if prompt}
  <NamePrompt {...prompt} onSubmit={prompt.submit} onCancel={() => (prompt = null)} />
{/if}
<div class="ui"><Overlays /></div>

<style>
  main {
    flex: 1;
    min-height: 0;
    position: relative;
  }
</style>
