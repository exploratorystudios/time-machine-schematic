import { describe, expect, it } from "vitest";
import { ARCHIVE_FILES } from "./archive/data";
import { readRepoFile } from "./lab-node";
import { formulaById, formulas, plotDefs, symbolColors, symbols, topicById, topics } from "./registry";

describe("research registry", () => {
  const ids = new Set(symbols.map((s) => s.id));
  it("has unique symbol and formula ids", () => {
    expect(ids.size).toBe(symbols.length);
    expect(formulaById.size).toBe(formulas.length);
  });
  it("uses only registered symbols, in formulas and plots", () => {
    for (const f of formulas) {
      for (const s of f.symbols) expect(ids.has(s), `${f.id}: ${s}`).toBe(true);
      for (const m of f.tex.matchAll(/\\sym\{([^}]+)\}/g))
        expect(ids.has(m[1] ?? ""), `${f.id}: \\sym{${m[1]}}`).toBe(true);
      expect(f.origin).toBe("austin");
    }
    for (const d of plotDefs)
      for (const s of [d.axes.x.sym, d.axes.y.sym, ...(d.params ?? []).map((p) => p.sym)])
        if (s) expect(ids.has(s), `${d.id}: ${s}`).toBe(true);
  });
  it("gives every symbol a color", () => {
    for (const s of symbols) expect(symbolColors[s.id]).toMatch(/^#[0-9A-F]{6}$/i);
  });
  it("cites real files and real line ranges", () => {
    for (const f of formulas) {
      const lines = readRepoFile(f.source.file).split("\n").length;
      const [a, b] = f.source.lines ?? [1, 1];
      expect(a).toBeGreaterThan(0);
      expect(b).toBeLessThanOrEqual(lines);
    }
    for (const d of plotDefs) expect(() => readRepoFile(d.source.file), d.id).not.toThrow();
  });
  it("links every paper formula to the equation line it transcribes", () => {
    const html = readRepoFile("temporal-mechanics.html").split("\n");
    for (const f of formulas.filter((x) => x.source.file === "temporal-mechanics.html"))
      expect(html[(f.source.lines?.[0] ?? 0) - 1], f.id).toContain('class="eq"');
  });
  it("wires plots, formulas and archive files into topics", () => {
    for (const d of plotDefs) for (const t of d.topics) expect(topicById.has(t), `${d.id} → ${t}`).toBe(true);
    for (const t of topics) {
      for (const f of t.formulas) expect(formulaById.has(f), `${t.id} → ${f}`).toBe(true);
      for (const a of t.archive) expect(ARCHIVE_FILES, `${t.id} → ${a}`).toContain(a);
    }
    expect(topics.every((t) => t.sections.length + t.plots.length > 0)).toBe(true);
  });
});
