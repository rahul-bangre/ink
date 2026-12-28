<script lang="ts">
  import { onMount } from "svelte";
  import { mountCanvas } from "./canvas";

  let host: HTMLDivElement;

  onMount(() => {
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    const theme = () => (dark.matches ? "dark" : "light");
    const canvas = mountCanvas(host, theme(), (api) => {
      if (import.meta.env.TAURI_ENV_DEBUG === "true") (window as any).__canvas = api;
    });
    const syncTheme = () => canvas.setTheme(theme());
    dark.addEventListener("change", syncTheme);
    return () => {
      dark.removeEventListener("change", syncTheme);
      canvas.destroy();
    };
  });
</script>

<div class="canvas" bind:this={host}></div>

<style>
  .canvas {
    height: 100%;
    letter-spacing: normal;
    line-height: normal;
  }
</style>
