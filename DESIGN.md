# ink: design system (5B, Black book)

ink is a Mac app for drawing in notebooks. A notebook is a folder, a page is one `.excalidraw`
file, and every page is its own endless canvas. Values below come from the approved 5B
mockup. Lines marked *added* were not part of the mockup.

## Principles

1. **The canvas fills the window.** Controls float over it or sit in the 56px top bar.
2. **Each notebook has one colour, its band.** Inside that notebook the band colour is the accent:
   active tool, selection box, current page. Nothing else in the chrome is coloured.
3. **Drawing colours are content.** Never use them for chrome.

## Colour

| Token | Value | Use |
|---|---|---|
| `--frame` | #0E0E0F | top bar, tool palette, page strip |
| `--canvas` | #19191B | canvas, active tab, page thumbnails |
| `--dots` | #38383C | canvas dot grid, 28px apart, about 1.2px radius |
| `--desk` | #2A2A2D | notebooks screen background |
| `--cover` | #1C1C1E | notebook covers, search field on the notebooks screen |
| `--spine` | #141415 | 10px strip on a cover's left edge |
| `--line` | #3A3A3D | borders of floating panels |
| `--line-strong` | #48484C | cover outline, divider on the notebooks screen |
| `--text` | #EDEDEB | primary text and icons |
| `--text-2` | #A6A6A3 | inactive tabs, "Saved", page counts |
| `--text-2-desk` | #B4B4B1 | secondary text on `--desk` |
| `--accent-ink` | #1D0D07 | icon on an accent fill |

Bands: coral #FF8A66, mint #86D3B0, sand #E6C870. *Added:* lilac #BCA7F2, rose #F0A3C4,
teal #7CCBD6, olive #B7CC6E and clay #D9A27C for a fourth notebook on. ink remembers each notebook's
band on this Mac, not in the drawings folder. Stroke colours offered: #E6E6E9, #74B8F0, #FF9A9A, #6FCF86.

## Type

Albert Sans, bundled with the app. Drawing text stays in Excalidraw's own fonts.

| Role | Size / line | Weight | Tracking |
|---|---|---|---|
| Controls, tabs | 15 / 20 | 500, 600 when active | 0 |
| Page name in the strip | 12 / 16 | 500 | 0 |
| Notebooks heading | 34 / 40 | 700 | -1px |
| Cover title | 40 / 44 | 700 | -1.2px |

## Drawing screen

* **Top bar:** 56 high, `--frame`. Tabs are 44 high and sit on the bottom edge, 8px top corners,
  18px side padding, with a 5 x 18 band before the name. The active tab is filled with `--canvas`,
  so it joins the page. Right side: "Saved", Notebooks, Export. *Added:* the Notebooks
  button. History is not built, so it has no button yet. Leave room for the traffic lights.
* **Tool palette:** floats 20px from the left, vertically centred. `--frame`, 1px `--line`,
  radius 10, padding 4. Buttons are 44 x 44, radius 7, 20px Lucide icons at 1.9 stroke. Order: select,
  pen, rectangle, ellipse, arrow, text, eraser, divider, four stroke colours (20px dots, the current
  one ringed in the accent).
* **Page strip:** floats centred, 16px from the bottom, same panel style, padding 8, gap 8.
  Thumbnails are 104 x 68, radius 5, and the current one has a 2px accent ring. A + adds a page.
  *Changed:* the page name sits under its thumbnail instead of on the canvas. Double-click renames it.
  *Added:* with many pages the strip scrolls sideways.
* **Style panel** (*added*): Excalidraw's own style controls in the panel style, on the right, shown while a
  drawing tool or a shape is selected.
* **Selection:** 1.5px accent outline with 8px square handles filled with `--canvas`.

## Notebooks screen

* 60px top bar with search and a primary "New notebook" button (`--text` fill, #19191B label).
* Covers sit three across, 40px gaps, 56px page margins, 470 high. Corners are 6px at the spine and
  18px on the open side. The 14px band runs the full height, 40px in from the right edge.
* A cover shows the notebook name, the last page as a thumbnail, and the page count.
* A "Last opened" row of page names sits under the covers, each with its band.
* *Added:* search replaces the covers with matching pages, by name or by text inside the drawing.

## Changes made outside ink

With nothing unsaved, the page updates in place without a message, so another program can stream changes
into it. With unsaved strokes, the outside file is left alone, the strokes continue on a new page named
"… (my version)", and a short message under the top bar says so.

## Not designed yet

The History view and light mode.
