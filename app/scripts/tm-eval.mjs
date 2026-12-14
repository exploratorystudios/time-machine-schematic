#!/usr/bin/env node
// Evaluates a JS expression against Austin's lab scripts, loaded unmodified in LAB_SCRIPTS order,
// and prints the result as JSON. The math agent computes numbers this way instead of re-implementing
// his model.
//   node app/scripts/tm-eval.mjs 'fieldLab.research'
//   echo '{"expr":"...","timeoutMs":20000}' | node app/scripts/tm-eval.mjs --stdin
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const repo = process.env.TM_REPO ? resolve(process.env.TM_REPO) : resolve(here, "../..");

// The same list as app/src/tm/runtime.ts; read it from there so the two can't drift.
function labScripts() {
  const src = readFileSync(join(repo, "app/src/tm/runtime.ts"), "utf8");
  const block = src.match(/LAB_SCRIPTS\s*=\s*\[([\s\S]*?)\]/);
  if (!block) throw new Error("LAB_SCRIPTS not found in app/src/tm/runtime.ts");
  return [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

function toJSON(value, maxItems) {
  const seen = new WeakSet();
  const walk = (v, depth) => {
    if (typeof v === "number") return Number.isFinite(v) ? v : String(v);
    if (typeof v === "bigint") return v.toString();
    if (typeof v === "function") return `[function ${v.name || "anonymous"}]`;
    if (v === undefined) return null;
    if (v === null || typeof v !== "object") return v;
    if (seen.has(v)) return "[circular]";
    if (depth > 12) return "[depth]";
    seen.add(v);
    if (ArrayBuffer.isView(v)) v = Array.from(v);
    if (Array.isArray(v)) {
      const out = v.slice(0, maxItems).map((x) => walk(x, depth + 1));
      if (v.length > maxItems) out.push(`[+${v.length - maxItems} more]`);
      return out;
    }
    if (v instanceof Map) return walk(Object.fromEntries(v), depth);
    if (v instanceof Set) return walk([...v], depth);
    const out = {};
    for (const [k, x] of Object.entries(v)) out[k] = walk(x, depth + 1);
    return out;
  };
  return walk(value, 0);
}

async function main() {
  const args = process.argv.slice(2);
  let req = { expr: args.filter((a) => !a.startsWith("--")).join(" ") };
  if (args.includes("--stdin")) req = JSON.parse(readFileSync(0, "utf8"));
  if (args.includes("--list")) req.expr = "__globals";
  const timeout = Math.min(Number(req.timeoutMs ?? 20000), 120000);
  const maxItems = Math.min(Number(req.maxItems ?? 5000), 200000);
  if (!req.expr?.trim()) throw new Error("usage: tm-eval.mjs '<expression>'");

  const logs = [];
  const log = (...a) => logs.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" "));
  const ctx = vm.createContext({ console: { log, info: log, warn: log, error: log, debug: log } });
  const files = labScripts();
  const declared = [];
  for (const rel of files) {
    const code = readFileSync(join(repo, rel), "utf8");
    for (const m of code.matchAll(/^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm))
      declared.push(m[1]);
    new vm.Script(code, { filename: rel }).runInContext(ctx, { timeout: 30000 });
  }
  if (req.expr === "__globals") {
    process.stdout.write(`${JSON.stringify({ ok: true, files, globals: declared })}\n`);
    return;
  }
  // An expression, or a block of statements whose last expression is the value.
  const wrapped = `(() => { ${/\breturn\b|;|\n/.test(req.expr) ? req.expr : `return (${req.expr});`} })()`;
  let value = new vm.Script(wrapped, { filename: "expr.js" }).runInContext(ctx, { timeout });
  if (value && typeof value.then === "function") value = await value;
  process.stdout.write(`${JSON.stringify({ ok: true, value: toJSON(value, maxItems), logs })}\n`);
}

main().catch((err) => {
  process.stdout.write(`${JSON.stringify({ ok: false, error: String(err?.stack ?? err).slice(0, 4000) })}\n`);
  process.exitCode = 1;
});
