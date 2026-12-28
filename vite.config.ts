import { cp, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, normalize, sep } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

const fontsDir = fileURLToPath(new URL("./node_modules/@excalidraw/excalidraw/dist/prod/fonts", import.meta.url));

function bundleCanvasFonts(): Plugin {
  let outDir = "";
  return {
    name: "bundle-canvas-fonts",
    configResolved(config) {
      outDir = join(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use("/fonts", async (req, res, next) => {
        const file = normalize(join(fontsDir, decodeURIComponent((req.url ?? "").split("?")[0])));
        if (!file.startsWith(fontsDir + sep)) return next();
        try {
          const font = await readFile(file);
          res.setHeader("Content-Type", "font/woff2");
          res.end(font);
        } catch {
          res.statusCode = 404;
          res.end();
        }
      });
    },
    async writeBundle() {
      await cp(fontsDir, join(outDir, "fonts"), { recursive: true });
    },
  };
}

export default defineConfig({
  plugins: [svelte(), bundleCanvasFonts()],
  clearScreen: false,
  envPrefix: ["VITE_", "TAURI_ENV_DEBUG"],
  server: { port: 1430, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
  build: { target: "safari16", sourcemap: false, chunkSizeWarningLimit: 4000 },
});
