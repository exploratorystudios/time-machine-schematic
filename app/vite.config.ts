import { cpSync, createReadStream, existsSync, statSync } from "node:fs";
import { join, normalize } from "node:path";
import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Austin's research (lab/, assets/, the three pages) is served from the repo root at /tm/ and
// copied verbatim into the build. Never copied into src/: scripts/math-integrity.mjs guards it.
const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const tmEntries = [
  "lab",
  "assets",
  "research-archive",
  "index.html",
  "temporal-mechanics.html",
  "time_machine.html",
];
const types: Record<string, string> = {
  js: "text/javascript",
  html: "text/html",
  css: "text/css",
  gif: "image/gif",
  png: "image/png",
  pdf: "application/pdf",
  txt: "text/plain",
};
function timeMachineResearch() {
  let outDir = "dist";
  return {
    name: "time-machine-research",
    configResolved(c: { build: { outDir: string } }) {
      outDir = c.build.outDir;
    },
    configureServer(server: {
      middlewares: {
        use: (
          f: (req: { url?: string }, res: import("node:http").ServerResponse, next: () => void) => void,
        ) => void;
      };
    }) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith("/tm/")) return next();
        const rel = normalize(decodeURIComponent(req.url.slice(4).split("?")[0] ?? ""));
        const file = join(repoRoot, rel);
        if (
          !tmEntries.some((e) => rel === e || rel.startsWith(`${e}/`)) ||
          !existsSync(file) ||
          statSync(file).isDirectory()
        )
          return next();
        res.setHeader("Content-Type", types[file.split(".").pop() ?? ""] ?? "application/octet-stream");
        createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      for (const e of tmEntries) cpSync(join(repoRoot, e), join(outDir, "tm", e), { recursive: true });
    },
  };
}

// Tauri sets TAURI_DEV_HOST when running on a device (iOS/Android) over the LAN.
const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [
    timeMachineResearch(),
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**", "**/backend/**"] },
  },
  envPrefix: ["VITE_", "TAURI_ENV_"],
  build: {
    target: process.env.TAURI_ENV_PLATFORM === "windows" ? "chrome120" : "safari16",
    minify: process.env.TAURI_ENV_DEBUG ? false : "oxc",
    sourcemap: Boolean(process.env.TAURI_ENV_DEBUG),
  },
  test: {
    // The on-disk transform cache keeps serving an old import.meta.glob result after new files
    // appear, so a freshly added *.demo.tsx went missing from the gallery tests.
    fsModuleCache: false,
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
