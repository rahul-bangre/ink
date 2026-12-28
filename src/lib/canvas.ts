import "@excalidraw/excalidraw/index.css";
import { Excalidraw, MainMenu } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI, ExcalidrawProps } from "@excalidraw/excalidraw/types";
import { createElement } from "react";
import { createRoot } from "react-dom/client";

declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH: string | string[] | undefined;
  }
}

window.EXCALIDRAW_ASSET_PATH = "/";

export type CanvasTheme = "light" | "dark";

export interface CanvasHandle {
  setTheme: (theme: CanvasTheme) => void;
  destroy: () => void;
}

// TODO: bring back open, save and image export once ink reads and writes files itself
const UI_OPTIONS: ExcalidrawProps["UIOptions"] = {
  canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false, toggleTheme: false },
};

const menu = createElement(
  MainMenu,
  null,
  createElement(MainMenu.DefaultItems.SearchMenu),
  createElement(MainMenu.DefaultItems.Help),
  createElement(MainMenu.DefaultItems.ClearCanvas),
  createElement(MainMenu.Separator),
  createElement(MainMenu.DefaultItems.ChangeCanvasBackground),
);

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

export function mountCanvas(
  host: HTMLElement,
  theme: CanvasTheme,
  onReady?: (api: ExcalidrawImperativeAPI) => void,
): CanvasHandle {
  const root = createRoot(host);
  const render = (theme: CanvasTheme) =>
    root.render(
      createElement(
        Excalidraw,
        { theme, excalidrawAPI: onReady, UIOptions: UI_OPTIONS, handleKeyboardGlobally: true, autoFocus: true },
        menu,
      ),
    );
  render(theme);
  preloadPickableFonts().catch((error) => console.error("Could not preload canvas fonts", error));
  return { setTheme: render, destroy: () => root.unmount() };
}
