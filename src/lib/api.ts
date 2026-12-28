import { invoke } from "@tauri-apps/api/core";
import type { PageStore, ReadOutcome, SaveOutcome, StoredPage } from "./session";

export interface Page {
  path: string;
  name: string;
  modified: number;
}

export interface Notebook {
  path: string;
  pages: Page[];
}

export const EMPTY_DRAWING = JSON.stringify(
  {
    type: "excalidraw",
    version: 2,
    source: "ink",
    elements: [],
    appState: { gridSize: 20, gridStep: 5, gridModeEnabled: false, viewBackgroundColor: "#ffffff" },
    files: {},
  },
  null,
  2,
);

export const api = {
  openLibrary: () => invoke<Notebook[]>("open_library"),
  listLibrary: () => invoke<Notebook[]>("list_library"),
  readPage: (path: string, known: string | null = null) => invoke<ReadOutcome>("read_page", { path, known }),
  savePage: (path: string, content: string, expected: string) =>
    invoke<SaveOutcome>("save_page", { path, content, expected }),
  createPage: (notebook: string, name: string, content: string) =>
    invoke<StoredPage>("create_page", { notebook, name, content }),
  createNotebook: (name: string) => invoke<string>("create_notebook", { name }),
  renamePage: (path: string, name: string) => invoke<string>("rename_page", { path, name }),
  movePage: (path: string, notebook: string) => invoke<string>("move_page", { path, notebook }),
  renameNotebook: (path: string, name: string) => invoke<string>("rename_notebook", { path, name }),
  trash: (path: string) => invoke<void>("trash", { path }),
  searchPages: (query: string) => invoke<string[]>("search_pages", { query }),
  reveal: (path: string) => invoke<void>("reveal", { path }),
  exportFile: (path: string, bytes: Uint8Array) =>
    invoke<void>("export_file", bytes, { headers: { "x-path": new TextEncoder().encode(path).join(",") } }),
  quit: () => invoke<void>("quit"),
};

export function pageName(path: string) {
  return path.slice(path.lastIndexOf("/") + 1).replace(/\.excalidraw$/, "");
}

export function notebookOf(path: string) {
  return path.slice(0, Math.max(0, path.lastIndexOf("/")));
}

export const pageStore: PageStore = {
  read: api.readPage,
  save: api.savePage,
  createBeside: (path, label, content) =>
    api.createPage(notebookOf(path), label ? `${pageName(path)} (${label})` : pageName(path), content),
};

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
