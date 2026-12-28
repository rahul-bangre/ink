import { api, notebookOf, pageName, type Notebook } from "./api";
import { prefs } from "./ui.svelte";

const BANDS = ["#FF8A66", "#86D3B0", "#E6C870", "#BCA7F2", "#F0A3C4", "#7CCBD6", "#B7CC6E", "#D9A27C"];
const LAST_OPENED_LIMIT = 30;

export const library = $state({
  notebooks: [] as Notebook[],
  loaded: false,
  bands: prefs.get<Record<string, string>>("bands", {}),
  order: prefs.get<Record<string, string[]>>("order", {}),
  lastOpened: prefs.get<string[]>("last-opened", []),
});

export function show(notebooks: Notebook[]) {
  for (const { path } of notebooks) library.bands[path] ??= nextBand(notebooks);
  prefs.set("bands", library.bands);
  library.notebooks = notebooks.map((notebook) => ({ ...notebook, pages: inOrder(notebook) }));
  library.loaded = true;
}

export async function refresh() {
  show(await api.listLibrary());
}

function nextBand(notebooks: Notebook[]) {
  const used = notebooks.map(({ path }) => library.bands[path]);
  const uses = (band: string) => used.filter((other) => other === band).length;
  return BANDS.reduce((best, band) => (uses(band) < uses(best) ? band : best));
}

function inOrder({ path, pages }: Notebook) {
  const names = library.order[path] ?? [];
  const position = (name: string) => {
    const index = names.indexOf(name);
    return index < 0 ? names.length : index;
  };
  const sorted = [...pages].sort((a, b) => position(a.name) - position(b.name));
  library.order[path] = sorted.map((page) => page.name);
  prefs.set("order", library.order);
  return sorted;
}

export function label(notebook: string) {
  return notebook || "loose";
}

export function bandOf(notebook: string) {
  return library.bands[notebook] ?? BANDS[0];
}

export function allPages() {
  return library.notebooks.flatMap((notebook) => notebook.pages);
}

export function lastOpenedPages() {
  const pages = new Map(allPages().map((page) => [page.path, page]));
  return library.lastOpened.flatMap((path) => pages.get(path) ?? []);
}

export function lastPageOf(notebook: Notebook) {
  return lastOpenedPages().find((page) => notebookOf(page.path) === notebook.path) ?? notebook.pages[0];
}

export function rememberOpened(path: string) {
  library.lastOpened = [path, ...library.lastOpened.filter((other) => other !== path)].slice(0, LAST_OPENED_LIMIT);
  prefs.set("last-opened", library.lastOpened);
}

export interface View {
  scrollX: number;
  scrollY: number;
  zoom: number;
  title: { x: number; y: number };
}

export const views = {
  get: (path: string) => prefs.get<View | null>("view:" + path, null),
  set: (path: string, view: View) => prefs.set("view:" + path, view),
};

export function pageMoved(from: string, to: string) {
  const view = views.get(from);
  if (view) views.set(to, view);
  library.lastOpened = library.lastOpened.map((path) => (path === from ? to : path));
  prefs.set("last-opened", library.lastOpened);
  if (notebookOf(from) === notebookOf(to)) {
    const names = library.order[notebookOf(from)];
    if (names) library.order[notebookOf(from)] = names.map((name) => (name === pageName(from) ? pageName(to) : name));
  }
}

export function notebookMoved(from: string, to: string) {
  for (const page of allPages()) {
    if (notebookOf(page.path) === from) pageMoved(page.path, `${to}/${pageName(page.path)}.excalidraw`);
  }
  library.bands[to] = bandOf(from);
  library.order[to] = library.order[from] ?? [];
  delete library.bands[from];
  delete library.order[from];
}
