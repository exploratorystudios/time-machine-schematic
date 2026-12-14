// Loads the Rust plot engine (engine/, built to WebAssembly by `npm run build:engine`) once.
import type { Engine } from "./pkg/tm_plot_engine";

export type WasmEngine = Engine;
type Module = typeof import("./pkg/tm_plot_engine");

let loading: Promise<Module> | undefined;

export function loadEngine(): Promise<Module> {
  loading ??= import("./pkg/tm_plot_engine").then(async (m) => {
    await m.default();
    return m;
  });
  // A failed load (no wasm in a test runner, a blocked fetch) may be retried.
  loading.catch(() => {
    loading = undefined;
  });
  return loading;
}
