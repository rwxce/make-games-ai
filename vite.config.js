import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  root: "site",
  base: "./",
  publicDir: resolve(import.meta.dirname, "site/public"),
  build: {
    outDir: resolve(import.meta.dirname, "_site"),
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, "site/index.html"),
        play: resolve(import.meta.dirname, "site/play.html"),
      },
    },
  },
  server: { port: 5173 },
});
