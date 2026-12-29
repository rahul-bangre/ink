declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH: string | string[] | undefined;
    EXCALIDRAW_EXPORT_SOURCE: string;
    EXCALIDRAW_THROTTLE_RENDER: boolean | undefined;
  }
}

window.EXCALIDRAW_ASSET_PATH = "/";
window.EXCALIDRAW_EXPORT_SOURCE = "ink";
window.EXCALIDRAW_THROTTLE_RENDER = true;

export {};
