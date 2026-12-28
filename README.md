# ink

A local drawing app for macOS, with [Excalidraw](https://github.com/excalidraw/excalidraw)'s canvas inside a small native window. No account, and it works offline.

Drawings live in `~/Documents/Drawings` as plain `.excalidraw` files. A folder is a notebook, a file is a page, and files outside any folder show up as "loose".

* **Autosave.** Strokes are saved within a second, and again when you switch pages, leave the app or quit.
* **Safe with other tools.** Edit the files with git, a script or excalidraw.com, and ink updates the open page. If you have unsaved strokes at that moment, ink keeps both versions as separate pages.
* **Search** page names and the text inside drawings.
* **Export** a page as PNG or SVG.

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `⌘N` | New page |
| `⇧⌘N` | New notebook |
| `⌘P` | Search every page |
| `⇧⌘O` | Notebooks |
| `⌥⌘←`, `⌥⌘→` | Previous or next page |
| `V` `P` `R` `O` `A` `T` `E` | Select, pen, rectangle, ellipse, arrow, text, eraser |

Excalidraw's other shortcuts work too. Press `?` on a page to see them.

## Build from source

You need [Rust](https://rustup.rs) 1.93 or later and [Node.js](https://nodejs.org) 20.19 or later.

```sh
git clone https://github.com/rahul-bangre/ink.git
cd ink
npm install
npm run tauri dev
npm run tauri build -- --bundles app
npm test
cd src-tauri && cargo test
```

ink is built with [Tauri](https://tauri.app) and [Svelte](https://svelte.dev). Excalidraw is a React component, mounted by `src/lib/canvas.ts`. Its fonts are copied from the npm package into the app at build time.

## Driving a debug build from a script

Debug builds run any `.js` file dropped into the folder named by `INK_AUTOMATION`, and append what the script passes to the `automation_report` command to `out.log` there. Set `INK_LIBRARY` to use another drawings folder. Release builds include neither. [DESIGN.md](DESIGN.md) holds the visual rules.
