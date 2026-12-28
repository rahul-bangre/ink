<script lang="ts">
  import { ArrowUpRight, Circle, Eraser, MousePointer2, Pencil, Square, Type } from "@lucide/svelte";
  import type { CanvasState, PageCanvasHandle, Tool } from "./canvas";
  import { drawnAs } from "./colour";

  let { canvas, drawing }: { canvas: PageCanvasHandle; drawing: CanvasState } = $props();

  const tools: { tool: Tool; label: string; key: string; icon: typeof Square }[] = [
    { tool: "selection", label: "Select", key: "V", icon: MousePointer2 },
    { tool: "freedraw", label: "Pen", key: "P", icon: Pencil },
    { tool: "rectangle", label: "Rectangle", key: "R", icon: Square },
    { tool: "ellipse", label: "Ellipse", key: "O", icon: Circle },
    { tool: "arrow", label: "Arrow", key: "A", icon: ArrowUpRight },
    { tool: "text", label: "Text", key: "T", icon: Type },
    { tool: "eraser", label: "Eraser", key: "E", icon: Eraser },
  ];
  const strokes = [
    { label: "White", shown: "#E6E6E9", drawn: "#1e1e1e" },
    ...[
      ["Blue", "#74B8F0"],
      ["Red", "#FF9A9A"],
      ["Green", "#6FCF86"],
    ].map(([label, shown]) => ({ label, shown, drawn: drawnAs(shown) })),
  ];
</script>

<div class="palette panel ui" role="toolbar" aria-label="Drawing tools" aria-orientation="vertical">
  {#each tools as { tool, label, key, icon: Icon } (tool)}
    <button
      class="tool"
      class:active={drawing.tool === tool}
      aria-label={label}
      aria-pressed={drawing.tool === tool}
      title="{label} ({key})"
      onclick={() => canvas.setTool(tool)}
    >
      <Icon size={20} strokeWidth={1.9} aria-hidden="true" />
    </button>
  {/each}
  <span class="divider"></span>
  {#each strokes as { label, shown, drawn } (label)}
    <button
      class="stroke"
      aria-label={label}
      aria-pressed={drawing.stroke === drawn}
      title={label}
      onclick={() => canvas.setStroke(drawn)}
    >
      <span class:current={drawing.stroke === drawn} style="background: {shown}"></span>
    </button>
  {/each}
</div>

<style>
  .palette {
    position: absolute;
    left: 20px;
    top: 50%;
    transform: translateY(-50%);
    padding: 4px;
    display: flex;
    flex-direction: column;
    z-index: 5;
  }
  .tool,
  .stroke {
    width: 44px;
    height: 44px;
    border-radius: 7px;
    display: grid;
    place-items: center;
  }
  .stroke {
    height: 34px;
  }
  .tool:hover {
    background: var(--hover);
  }
  .tool.active {
    background: var(--band);
    color: var(--accent-ink);
  }
  .divider {
    height: 1px;
    background: var(--line);
    margin: 4px 8px;
  }
  .stroke span {
    width: 20px;
    height: 20px;
    border-radius: 50%;
  }
  .stroke span.current {
    box-shadow: 0 0 0 3px var(--frame), 0 0 0 5px var(--band);
  }
</style>
