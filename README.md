# ink

A local drawing app for macOS, with [Excalidraw](https://github.com/excalidraw/excalidraw)'s canvas inside a small native window. No account, and it works offline.

ink is at an early stage: you can draw, but **drawings aren't saved yet** and are lost when you quit.

## Build from source

You need [Rust](https://rustup.rs) 1.93 or later and [Node.js](https://nodejs.org) 20.19 or later.

```sh
git clone https://github.com/rahul-bangre/ink.git
cd ink
npm install
npm run tauri dev
npm run tauri build -- --bundles app
```

ink is built with [Tauri](https://tauri.app) and [Svelte](https://svelte.dev). Excalidraw is a React component, mounted by `src/lib/canvas.ts`. Its fonts are copied from the npm package into the app at build time.

## Driving a debug build from a script

Debug builds run any `.js` file dropped into the folder named by `INK_AUTOMATION`, and append what the script passes to the `automation_report` command to `out.log` there. Release builds don't include this.
