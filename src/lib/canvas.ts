import "./excalidraw-env";
import "@excalidraw/excalidraw/index.css";
import "./canvas.css";
import {
  CaptureUpdateAction,
  Excalidraw,
  exportToBlob,
  exportToSvg,
  getCommonBounds,
  newElementWith,
  restore,
  serializeAsJSON,
} from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { AppState, ExcalidrawImperativeAPI, ExcalidrawProps } from "@excalidraw/excalidraw/types";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { drawnAs, INVERT } from "./colour";
import type { View } from "./library.svelte";
import type { PageCanvas } from "./session";

document.documentElement.style.setProperty("--drawing-filter", `invert(${INVERT}) hue-rotate(180deg)`);

export type Tool = "selection" | "freedraw" | "rectangle" | "ellipse" | "arrow" | "text" | "eraser";

export interface CanvasState {
  tool: string;
  stroke: string;
}

export interface CanvasEvents {
  onReady(canvas: PageCanvasHandle): void;
  onEdited(): void;
  onState(state: CanvasState): void;
  onView(view: View): void;
}

export interface PageCanvasHandle extends PageCanvas {
  setTool(tool: Tool): void;
  setStroke(color: string): void;
  finishTyping(): void;
}

const UI_OPTIONS: ExcalidrawProps["UIOptions"] = {
  canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false, toggleTheme: false },
};

const DOT_SPACING = 28;
const CLOSEST_DOTS = 18;
const SEE_THROUGH = "transparent";
const CONTENT_AT = { x: 200, y: 110 };
const THUMBNAIL_PIXELS = 640;

const PICKABLE_FONTS = ["Excalifont", "Nunito", "Lilita One", "Comic Shanns"];
const LATIN_SAMPLE = "abcABC123éü";
const REGISTRATION_POLL_MS = 20;
const REGISTRATION_ATTEMPTS = 250;

const familyName = (face: FontFace) => face.family.replace(/["']/g, "");

// XXX: Excalidraw measures text before its font has loaded and never remeasures, and it has no event for font registration
async function preloadPickableFonts() {
  for (let attempt = 0; attempt < REGISTRATION_ATTEMPTS; attempt++) {
    const registered = new Set([...document.fonts].map(familyName));
    if (PICKABLE_FONTS.every((family) => registered.has(family))) break;
    await new Promise((resolve) => setTimeout(resolve, REGISTRATION_POLL_MS));
  }
  await Promise.all(PICKABLE_FONTS.map((family) => document.fonts.load(`20px "${family}"`, LATIN_SAMPLE)));
}

export function parseDrawing(content: string) {
  const drawing = JSON.parse(content);
  if (!Array.isArray(drawing?.elements)) throw new Error("This file isn't an Excalidraw drawing");
  return restore(drawing, null, null, { repairBindings: true });
}

const NOISE = new Set(["version", "versionNonce", "updated", "index", "seed"]);

function signatureOf(elements: readonly ExcalidrawElement[], background: string) {
  return JSON.stringify([background, elements], (key, value) => (NOISE.has(key) ? undefined : value));
}

function firstView(elements: readonly ExcalidrawElement[]): View {
  if (!elements.length) return { scrollX: 0, scrollY: 0, zoom: 1 };
  const [left, top] = getCommonBounds(elements);
  return { scrollX: CONTENT_AT.x - left, scrollY: CONTENT_AT.y - top, zoom: 1 };
}

function placeDots(dots: HTMLElement, { scrollX, scrollY, zoom }: View) {
  let spacing = DOT_SPACING * zoom;
  while (spacing < CLOSEST_DOTS) spacing *= 2;
  while (spacing >= 2 * CLOSEST_DOTS) spacing /= 2;
  const offset = (scroll: number) => ((scroll * zoom) % spacing) - spacing;
  dots.style.transform = `translate(${offset(scrollX)}px, ${offset(scrollY)}px) scale(${spacing / DOT_SPACING})`;
}

function keepUnchanged(current: readonly ExcalidrawElement[], next: readonly ExcalidrawElement[]) {
  const known = new Map(current.map((element) => [element.id, element]));
  return next.map((element) => {
    const existing = known.get(element.id);
    return existing && JSON.stringify(existing) === JSON.stringify(element) ? existing : element;
  });
}

export function mountCanvas(host: HTMLElement, content: string, savedView: View | null, events: CanvasEvents) {
  const drawing = parseDrawing(content);
  let background = drawing.appState.viewBackgroundColor;
  let view = savedView ?? firstView(drawing.elements);
  let api: ExcalidrawImperativeAPI;
  let ready = false;

  const dots = document.createElement("div");
  dots.className = "dots";
  placeDots(dots, view);

  const handle: PageCanvasHandle = {
    signature: () => signatureOf(api.getSceneElements(), background),
    content: () =>
      serializeAsJSON(
        api.getSceneElementsIncludingDeleted(),
        { ...api.getAppState(), viewBackgroundColor: background },
        api.getFiles(),
        "local",
      ),
    isMidGesture() {
      const state = api.getAppState();
      return state.cursorButton === "down" || !!state.editingTextElement || !!state.newElement;
    },
    replace(content) {
      const next = parseDrawing(content);
      background = next.appState.viewBackgroundColor;
      api.addFiles(Object.values(next.files));
      api.updateScene({
        elements: keepUnchanged(api.getSceneElementsIncludingDeleted(), next.elements),
        captureUpdate: CaptureUpdateAction.NEVER,
      });
      api.history.clear();
    },
    setTool: (tool) => api.setActiveTool({ type: tool }),
    setStroke(strokeColor) {
      const selected = api.getAppState().selectedElementIds;
      api.updateScene({
        elements: api
          .getSceneElementsIncludingDeleted()
          .map((element) => (selected[element.id] ? newElementWith(element, { strokeColor }) : element)),
        appState: { currentItemStrokeColor: strokeColor },
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    },
    finishTyping() {
      if (host.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    },
  };

  const reportState = (state: AppState) =>
    events.onState({ tool: state.activeTool.type, stroke: state.currentItemStrokeColor });

  // XXX: Excalidraw reuses its cached shape images for wheel zoom but redraws them all on every step of a WebKit pinch
  const reuseShapeImages = (shouldCacheIgnoreZoom: boolean) => () => api?.updateScene({ appState: { shouldCacheIgnoreZoom } });
  host.addEventListener("gesturestart", reuseShapeImages(true));
  host.addEventListener("gestureend", reuseShapeImages(false));

  const root = createRoot(host);
  root.render(
    createElement(Excalidraw, {
      theme: "dark",
      initialData: {
        elements: drawing.elements,
        files: drawing.files,
        appState: {
          viewBackgroundColor: SEE_THROUGH,
          scrollX: view.scrollX,
          scrollY: view.scrollY,
          zoom: { value: view.zoom as AppState["zoom"]["value"] },
        },
      },
      excalidrawAPI: (value: ExcalidrawImperativeAPI) => {
        api = value;
        if (import.meta.env.TAURI_ENV_DEBUG === "true") (window as any).__canvas = value;
      },
      onChange: (_elements, state) => {
        reportState(state);
        if (ready) return events.onEdited();
        if (state.isLoading) return;
        ready = true;
        host.querySelector(".excalidraw")?.prepend(dots);
        events.onReady(handle);
      },
      onScrollChange: (scrollX, scrollY, zoom) => {
        if (!ready) return;
        view = { scrollX, scrollY, zoom: zoom.value };
        placeDots(dots, view);
        events.onView(view);
      },
      UIOptions: UI_OPTIONS,
      handleKeyboardGlobally: true,
      autoFocus: true,
    }),
  );
  preloadPickableFonts().catch((error) => console.error("Could not preload canvas fonts", error));
  return () => root.unmount();
}

export function bandStyle(band: string) {
  return `--band: ${band}; --band-under-filter: ${drawnAs(band)}`;
}

export async function thumbnail(content: string): Promise<string | null> {
  const { elements, files } = parseDrawing(content);
  const visible = elements.filter((element) => !element.isDeleted);
  if (!visible.length) return null;
  const blob = await exportToBlob({
    elements: visible,
    files,
    appState: { exportBackground: false, exportWithDarkMode: false },
    maxWidthOrHeight: THUMBNAIL_PIXELS,
    exportPadding: 12,
  });
  return URL.createObjectURL(blob);
}

export type ExportFormat = "png" | "svg";

export async function exportDrawing(content: string, format: ExportFormat): Promise<Uint8Array> {
  const { elements, files, appState } = parseDrawing(content);
  const options = {
    elements: elements.filter((element) => !element.isDeleted),
    files,
    appState: { exportBackground: true, exportWithDarkMode: false, viewBackgroundColor: appState.viewBackgroundColor },
    exportPadding: 24,
  };
  if (format === "svg") return new TextEncoder().encode((await exportToSvg(options)).outerHTML);
  const blob = await exportToBlob({ ...options, getDimensions: (width: number, height: number) => ({ width: width * 2, height: height * 2, scale: 2 }) });
  return new Uint8Array(await blob.arrayBuffer());
}
