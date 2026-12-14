// Builds the Rust plot engine (engine/) to WebAssembly and writes its JS bindings to
// src/plot/engine/pkg, which is not committed. Runs before dev, build, typecheck and test; a
// second run with nothing changed is a no-op.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = join(dirname(fileURLToPath(import.meta.url)), "..");
const crate = join(app, "engine");
const out = join(app, "src", "plot", "engine", "pkg");
const wasm = join(crate, "target", "wasm32-unknown-unknown", "wasm", "tm_plot_engine.wasm");
const built = join(out, "tm_plot_engine_bg.wasm");

function newest(p) {
  const st = statSync(p);
  if (!st.isDirectory()) return st.mtimeMs;
  return Math.max(0, ...readdirSync(p).map((n) => (n === "target" ? 0 : newest(join(p, n)))));
}
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: "inherit", cwd: crate, ...opts });
  if (r.error?.code === "ENOENT") return null;
  if (r.status !== 0) process.exit(r.status ?? 1);
  return r;
}
function fail(msg) {
  console.error(`\nbuild-engine: ${msg}\n`);
  process.exit(1);
}

if (existsSync(built) && statSync(built).mtimeMs >= newest(crate) && !process.argv.includes("--force")) {
  process.exit(0);
}

const cargo = run("cargo", ["build", "--lib", "--profile", "wasm", "--target", "wasm32-unknown-unknown"]);
if (!cargo)
  fail(
    "cargo not found. Install Rust from https://rustup.rs, then: rustup target add wasm32-unknown-unknown",
  );

const lock = readFileSync(join(crate, "Cargo.lock"), "utf8");
const want = /name = "wasm-bindgen"\nversion = "([^"]+)"/.exec(lock)?.[1];
const have = spawnSync("wasm-bindgen", ["--version"], { encoding: "utf8" });
const install = `cargo install wasm-bindgen-cli --version ${want} --locked`;
if (have.error) fail(`wasm-bindgen not found. Install the matching CLI:\n  ${install}`);
if (want && !have.stdout.includes(want))
  fail(`wasm-bindgen CLI is ${have.stdout.trim()}, the crate needs ${want}:\n  ${install}`);

run("wasm-bindgen", [
  "--target",
  "web",
  "--remove-name-section",
  "--remove-producers-section",
  "--out-dir",
  out,
  "--out-name",
  "tm_plot_engine",
  wasm,
]);
console.log(`plot engine: ${(statSync(built).size / 1e6).toFixed(2)} MB wasm -> src/plot/engine/pkg`);
