// The catalog against Austin's real files: every listed function is where the catalog says it is,
// every call a plot names is accounted for, and every cross-link reads the same from both ends.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LAB_SCRIPTS } from "@/tm/runtime";
import { buildCatalog, catalogFiles, pageScripts, parseCalls, parseFile, searchCatalog } from "./catalog";
import { readRepoFile } from "./lab-node";
import { formulas, plotDefs, topics } from "./registry";
import { visuals } from "./visuals";

/**
 * Calls written in a plot's `calls` that are NOT one of Austin's JavaScript functions, with the
 * reason. Keyed "object.method" (or the bare name). Anything unresolved that is not listed here
 * fails the test.
 */
const UNRESOLVED: Record<string, string> = {
  // load-bearing-crystal-to-scale reads the output of his Python study; there is no JavaScript to locate.
  "stasis_envelope2.run": "Python: research-archive/…/studies/stasis_envelope2.py, run offline by him",
  run: "the same Python run(), written without its module name",
  // The plot's own local names inside the calls string, not names in his files.
  "beam.steadyWave":
    "one-beam-crystal-tune: `beam` is the plot's local name for an emittedPulse.model(…); the string never says so",
  far: "toolkit plots: `far(distance)` is shorthand for the far-probe radius; his function is farRadius (viewer.js:79)",
  scene:
    "held-clock plots: `scene(frame)` is the plot's own helper that turns one of his data frames into a scene",
  f: "toolkit layer slice maps: `f(…)` names his normalizer's per-layer field function inside paintSlices, not a top-level name",
  selectExperiment:
    "ml-spacing-drift: selectExperiment() is his axis setup in magnetic-lattice/animation.js:60, a page script the catalog does not index",
};

/** JavaScript's own methods, which a `calls` string may apply to his values. */
const JS_METHODS = new Set(
  "map filter reduce forEach find some every slice concat join flat flatMap includes indexOf sort reverse trim split toFixed fill".split(
    " ",
  ),
);
const JS_OBJECTS = new Set(["Math", "Number", "Array", "Object", "JSON"]);

/** The suite mutes console; the counts are part of this test's report. */
const say = (line: string) => process.stdout.write(`${line}\n`);

const files: Record<string, string> = {};
const read = (f: string) => {
  try {
    files[f] ??= readRepoFile(f);
  } catch {
    // reported by the catalog as a missing file
  }
};
const first = catalogFiles(plotDefs, LAB_SCRIPTS);
first.forEach(read);
for (const f of first) if (files[f]) pageScripts(f, files[f]).forEach(read);
const catalog = buildCatalog({ plotDefs, formulas, topics, visuals, labScripts: LAB_SCRIPTS, files });
const fnById = new Map(catalog.functions.map((f) => [f.id, f]));
const methodByPlot = new Map(catalog.methods.map((m) => [m.plot, m]));
const linesOf = (file: string, a: number, b: number) =>
  (files[file] ?? "")
    .split("\n")
    .slice(a - 1, b)
    .join("\n");

describe("catalog", () => {
  it("prints its counts", () => {
    const withComment = catalog.functions.filter((f) => f.comment).length;
    say(
      `catalog: ${catalog.counts.formulas} formulas, ${catalog.counts.functions} functions ` +
        `(${withComment} with a comment of his, ${catalog.functions.filter((f) => f.note).length} with a note of ours), ` +
        `${catalog.counts.methods} methods, ${catalog.counts.crossLinks} cross-links, ` +
        `${catalog.counts.unresolved} unresolved calls (${new Set(catalog.unresolved.map((u) => u.key)).size} distinct)`,
    );
    expect(catalog.counts.functions).toBeGreaterThan(50);
    expect(catalog.counts.methods).toBe(plotDefs.length);
    expect(catalog.counts.formulas).toBe(formulas.length);
    expect(catalog.missingFiles).toEqual([]);
  });

  it("finds every function in the named file at the stated lines", () => {
    for (const f of catalog.functions) {
      const at = linesOf(f.file, f.lines[0], f.lines[1]);
      expect(at, `${f.name} at ${f.id}`).toContain(f.signature);
      expect(f.signature, f.id).toMatch(/function\b|=>/);
      // Parsed again from the file alone: the same definition, at the same lines.
      const again = parseFile(f.file, files[f.file] ?? "").defs.find(
        (d) => d.lines[0] === f.lines[0] && d.signature === f.signature,
      );
      expect(again?.lines, f.id).toEqual(f.lines);
      expect(f.lines[1]).toBeGreaterThanOrEqual(f.lines[0]);
    }
  });

  it("quotes his comments and return statements verbatim", () => {
    for (const f of catalog.functions) {
      const text = files[f.file] ?? "";
      const fileLines = text.split("\n").map((l) => l.trim());
      for (const line of (f.comment ?? "").split("\n").filter(Boolean)) {
        const hit = fileLines.findIndex((l, i) => i >= f.lines[0] - 40 && i < f.lines[1] && l.includes(line));
        expect(hit, `${f.id}: "${line}"`).toBeGreaterThanOrEqual(0);
        expect(
          line.startsWith("//") || line.startsWith("/*") || line.startsWith("*"),
          `${f.id}: ${line}`,
        ).toBe(true);
      }
      if (f.returns) expect(linesOf(f.file, f.lines[0], f.lines[1]), f.id).toContain(f.returns);
    }
  });

  it("accounts for every object.method( a plot's calls names", () => {
    const loose: string[] = [];
    for (const d of plotDefs) {
      const named = (methodByPlot.get(d.id)?.functions ?? []).map((id) => fnById.get(id));
      const known = (method: string) =>
        JS_METHODS.has(method) || named.some((f) => f?.method === method || f?.signature.includes(method));
      for (const m of d.calls.matchAll(/([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)\(/g)) {
        const [, object, method] = m as unknown as [string, string, string];
        if (JS_OBJECTS.has(object) || known(method) || UNRESOLVED[`${object}.${method}`]) continue;
        loose.push(`${d.id}: ${object}.${method}(`);
      }
      // `).method(` and a leading `.method(`: links of a chain.
      for (const m of d.calls.matchAll(/(?:[)\]]|(?<![\w$)\]]))\.([A-Za-z_$][\w$]*)\(/g)) {
        const method = m[1] as string;
        if (known(method) || UNRESOLVED[`.${method}`]) continue;
        loose.push(`${d.id}: .${method}(`);
      }
    }
    expect(loose).toEqual([]);
  });

  it("leaves nothing unresolved outside the explicit list", () => {
    const extra = catalog.unresolved
      .filter((u) => !UNRESOLVED[u.key])
      .map((u) => `${u.plot}: ${u.key} — ${u.note}`);
    expect(extra).toEqual([]);
    const stale = Object.keys(UNRESOLVED).filter((k) => !catalog.unresolved.some((u) => u.key === k));
    if (stale.length) say(`catalog: UNRESOLVED entries no longer needed: ${stale.join(", ")}`);
  });

  it("has every function his plots call through get(...) in the factories' source", () => {
    // `calls` is the contract; this reads the factories themselves to catch a call it leaves out.
    const dir = join(process.cwd(), "src/research");
    const sources = ["plots.ts", ...readdirSync(join(dir, "visuals")).map((f) => `visuals/${f}`)].filter(
      (f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && !f.endsWith("types.ts"),
    );
    const have = new Set<string>();
    for (const f of catalog.functions)
      for (const n of [f.name, ...f.aliases])
        have.add(`${n.split(".")[0]?.replace(/\(\)$/, "")}.${f.method}`);
    // A global made by a factory answers to the factory's name too (emittedPulse = createEmittedPulse()).
    const factoryOf = new Map<string, string>();
    for (const f of LAB_SCRIPTS)
      for (const g of parseFile(f, files[f] ?? "").globals) if (g.factory) factoryOf.set(g.name, g.factory);
    const globals = new Set(
      LAB_SCRIPTS.flatMap((f) => parseFile(f, files[f] ?? "").globals.map((g) => g.name)),
    );
    const missing = new Set<string>();
    let checked = 0;
    for (const file of sources) {
      const src = readFileSync(join(dir, file), "utf8");
      const GET = String.raw`get(?:<[^>]*>)?\(\s*"([A-Za-z_$][\w$]*)"\s*\)`;
      const check = (object: string, method: string) => {
        if (!globals.has(object) || JS_METHODS.has(method)) return;
        checked++;
        if (have.has(`${object}.${method}`) || have.has(`${factoryOf.get(object)}.${method}`)) return;
        missing.add(`${object}.${method}`);
      };
      for (const m of src.matchAll(new RegExp(`${GET}\\.([A-Za-z_$][\\w$]*)\\(`, "g"))) check(m[1]!, m[2]!);
      // const lab = (get: LabGetter) => get("fieldLab");  then lab(get).gravity(…)
      const helpers = new Map(
        [
          ...src.matchAll(
            new RegExp(`const\\s+([A-Za-z_$][\\w$]*)\\s*=\\s*\\(get[^)]*\\)\\s*=>\\s*${GET}\\s*;`, "g"),
          ),
        ].map((m) => [m[1]!, m[2]!] as const),
      );
      for (const m of src.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\(get\)\.([A-Za-z_$][\w$]*)\(/g))
        if (helpers.has(m[1]!)) check(helpers.get(m[1]!)!, m[2]!);
      // const L = get("fieldLab"); … L.gravity(…): the nearest declaration of L above the use.
      const decls = [
        ...[
          ...src.matchAll(new RegExp(`(?:const|let)\\s+([A-Za-z_$][\\w$]*)\\s*=\\s*${GET}\\s*[;,]`, "g")),
        ].map((m) => ({
          name: m[1]!,
          global: m[2]!,
          at: m.index ?? 0,
        })),
        ...[...src.matchAll(/(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*([A-Za-z_$][\w$]*)\(get\)\s*[;,]/g)]
          .filter((m) => helpers.has(m[2]!))
          .map((m) => ({ name: m[1]!, global: helpers.get(m[2]!)!, at: m.index ?? 0 })),
      ];
      for (const use of src.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)\(/g)) {
        const decl = decls.filter((d) => d.name === use[1] && d.at < (use.index ?? 0)).pop();
        if (decl) check(decl.global, use[2]!);
      }
    }
    say(
      `catalog: ${checked} get(…).method( calls read from ${sources.length} factory files, ${missing.size} not named by any calls string`,
    );
    expect(checked).toBeGreaterThan(100);
    expect([...missing].sort()).toEqual(SOURCE_ONLY);
  });

  it("references only formulas that exist", () => {
    const ids = new Set(formulas.map((f) => f.id));
    for (const d of plotDefs)
      for (const f of d.formulas ?? []) expect(ids.has(f), `${d.id} -> ${f}`).toBe(true);
    for (const m of catalog.methods) for (const f of m.formulas) expect(ids.has(f)).toBe(true);
  });

  it("keeps every cross-link symmetric", () => {
    const formulaById = new Map(catalog.formulas.map((f) => [f.formula.id, f]));
    for (const f of catalog.formulas) {
      for (const p of f.plots)
        expect(methodByPlot.get(p)?.formulas, `${f.formula.id} -> ${p}`).toContain(f.formula.id);
      for (const id of f.functions)
        expect(fnById.get(id)?.formulas, `${f.formula.id} -> ${id}`).toContain(f.formula.id);
      for (const t of f.topics) expect(topics.find((x) => x.id === t)?.formulas).toContain(f.formula.id);
    }
    for (const fn of catalog.functions) {
      expect(fn.plots.length, fn.id).toBeGreaterThan(0);
      for (const p of fn.plots) expect(methodByPlot.get(p)?.functions, `${fn.id} -> ${p}`).toContain(fn.id);
      for (const id of fn.formulas)
        expect(formulaById.get(id)?.functions, `${fn.id} -> ${id}`).toContain(fn.id);
    }
    for (const m of catalog.methods) {
      for (const id of m.functions) expect(fnById.get(id)?.plots, `${m.plot} -> ${id}`).toContain(m.plot);
      for (const id of m.formulas) expect(formulaById.get(id)?.plots, `${m.plot} -> ${id}`).toContain(m.plot);
      for (const v of m.demos) expect(visuals.find((x) => x.id === v)?.plots).toContain(m.plot);
    }
    for (const v of visuals)
      for (const p of v.plots) if (methodByPlot.has(p)) expect(methodByPlot.get(p)?.demos).toContain(v.id);
  });

  it("reads call chains out of a calls string", () => {
    const c = parseCalls(
      "emittedPulse.model({geometry:'single'}).at([x,0,0]).sample(t), .steadyLag(A); cfg = fieldLab.configuration(5, 0)",
    );
    expect(
      c.map((x) => [x.root, ...x.members.map((m) => m.name + (m.called ? "()" : ""))].join(".")),
    ).toEqual([
      "emittedPulse.model().at().sample()",
      "geometry",
      "x",
      "t",
      ".steadyLag()",
      "A",
      "cfg",
      "fieldLab.configuration()",
    ]);
    expect(c.at(-1)?.boundTo).toBe("cfg");
  });

  it("parses definitions, comments and returns from his file style", () => {
    const src = [
      "const lab = (() => {",
      "  // Clock deficit.",
      "  // Two lines.",
      "  const deficit = beta => beta**2/(1+Math.sqrt(1-beta**2));",
      "  const s = 'function fake(a) { }'; // not code",
      "  function make({a,b=2},c) { // beside",
      "    const rateAt=r=>a*r;",
      "    return {rateAt, energyAt:r=>b*r, total(x){ return x+c; }};",
      "  }",
      "  return {deficit, make};",
      "})();",
    ].join("\n");
    const p = parseFile("x.js", src);
    expect(p.globals.map((g) => g.name)).toEqual(["lab"]);
    expect(p.defs.map((d) => `${d.name}@${d.lines.join("-")}`)).toEqual([
      "deficit@4-4",
      "make@6-9",
      "rateAt@7-7",
      "energyAt@8-8",
      "total@8-8",
    ]);
    const [deficit, make] = p.defs;
    expect(deficit?.signature).toBe("const deficit = beta =>");
    expect(deficit?.comment).toBe("// Clock deficit.\n// Two lines.");
    expect(deficit?.returns).toBe("beta**2/(1+Math.sqrt(1-beta**2))");
    expect(make?.signature).toBe("function make({a,b=2},c)");
    expect(make?.comment).toBe("// beside");
    expect(make?.returns).toBe("return {rateAt, energyAt:r=>b*r, total(x){ return x+c; }}");
  });

  it("searches names, files, comments and linked ids, and deep-links by function name", () => {
    const ctx = { topics, visuals };
    const gravity = searchCatalog(catalog, "fieldLab.gravity", ctx);
    expect(gravity.functions.map((f) => f.name)).toContain("fieldLab.gravity");
    expect(gravity.methods.length).toBeGreaterThan(0);
    expect(searchCatalog(catalog, "code-deficit", ctx).formulas.map((f) => f.formula.id)).toContain(
      "code-deficit",
    );
    expect(
      searchCatalog(catalog, "emitted-pulse.js steadyLag", ctx).functions.map((f) => f.method),
    ).toContain("steadyLag");
    expect(searchCatalog(catalog, "", ctx).functions.length).toBe(catalog.functions.length);
    for (const t of topics) {
      const hit = searchCatalog(catalog, "", ctx, t.id);
      expect(hit.formulas.length, t.id).toBe(
        t.formulas.filter((f) => formulas.some((x) => x.id === f)).length,
      );
      expect(hit.methods.length, t.id).toBe(t.plots.length);
    }
    expect(searchCatalog(catalog, "no-such-thing-zzz", ctx)).toEqual({
      formulas: [],
      functions: [],
      methods: [],
    });
  });
});

/**
 * Calls the factories make through get("…") that no plot's `calls` string names, so the catalog
 * cannot attribute them to a plot. Each one is a gap in a `calls` string, not in his code.
 */
const SOURCE_ONLY: string[] = [];
