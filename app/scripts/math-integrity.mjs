// Austin's frozen research files (his pages, assets and archived results) are the source of truth and must never
// change in this app. `node scripts/math-integrity.mjs --write` records their hashes; with no flag it checks them.
// The live engine is not frozen: lab/, time_machine.html and the archive's mirror of the lab's top-level engine files
// are rebuilt from tests/temporal-field-lab whenever the research moves on, so they are left out here (their own
// tests pin the functions the app runs).
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

// Under vitest's jsdom import.meta.url is not a file URL, and tests run from app/.
const here = import.meta.url.startsWith("file:")
  ? dirname(fileURLToPath(import.meta.url))
  : join(process.cwd(), "scripts");
const repo = join(here, "..", "..");
const manifest = join(here, "..", "math-integrity.json");
const roots = ["assets", "research-archive", "index.html", "temporal-mechanics.html"];
const LIVE_MIRROR = "research-archive/temporal-field-tests/temporal-field-lab/";
/** The archive's copy of the live lab's top-level engine files: scripts, styles and pages (its reports, studies
 * and data stay frozen). */
export const isLive = (path) => {
  if (!path.startsWith(LIVE_MIRROR)) return false;
  const rest = path.slice(LIVE_MIRROR.length);
  return !rest.includes("/") && /\.(js|css|html)$/.test(rest);
};

function walk(p) {
  const st = statSync(p);
  if (!st.isDirectory()) return [p];
  return readdirSync(p).flatMap((n) => walk(join(p, n)));
}

export function hashes() {
  const out = {};
  for (const r of roots)
    for (const f of walk(join(repo, r)).sort()) {
      const rel = relative(repo, f);
      if (!isLive(rel)) out[rel] = createHash("sha256").update(readFileSync(f)).digest("hex");
    }
  return out;
}

export function check() {
  const want = JSON.parse(readFileSync(manifest, "utf8"));
  const got = hashes();
  const bad = Object.keys(want).filter((k) => got[k] !== want[k]);
  return { bad, total: Object.keys(want).length };
}

if (import.meta.url.startsWith("file:") && process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--write")) {
    writeFileSync(manifest, `${JSON.stringify(hashes(), null, 1)}\n`);
    console.log("recorded", Object.keys(hashes()).length, "files");
  } else {
    const { bad, total } = check();
    if (bad.length) {
      console.error(`research files changed:\n${bad.join("\n")}`);
      process.exit(1);
    }
    console.log(`all ${total} research files unchanged`);
  }
}
