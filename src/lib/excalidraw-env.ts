declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH: string | string[] | undefined;
    EXCALIDRAW_EXPORT_SOURCE: string;
  }
}

window.EXCALIDRAW_ASSET_PATH = "/";
window.EXCALIDRAW_EXPORT_SOURCE = "ink";

export {};
