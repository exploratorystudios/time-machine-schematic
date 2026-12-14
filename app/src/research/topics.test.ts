import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { paperFormulas } from "./formulas-paper";
import { readRepoFile } from "./lab-node";
import { splitPage } from "./sections";
import { symbols } from "./symbols";
import { groups, topicById, topics } from "./topics";

const pages = {
  "index.html": splitPage("index.html", readRepoFile("index.html")),
  "temporal-mechanics.html": splitPage("temporal-mechanics.html", readRepoFile("temporal-mechanics.html")),
  "time_machine.html": splitPage("time_machine.html", readRepoFile("time_machine.html")),
};

describe("topic map", () => {
  it("points only at sections that exist in his pages", () => {
    for (const t of topics)
      for (const s of t.sections) expect(pages[s.page].has(s.id), `${t.id} → ${s.page}#${s.id}`).toBe(true);
  });
  it("covers every explainer section and every paper section", () => {
    const used = new Set(topics.flatMap((t) => t.sections.map((s) => `${s.page}#${s.id}`)));
    const missing = (["index.html", "temporal-mechanics.html"] as const)
      .flatMap((p) => [...pages[p].keys()].filter((k) => k !== "refs").map((k) => `${p}#${k}`))
      .filter((k) => !used.has(k));
    expect(missing).toEqual([]);
  });
  it("shows all 52 GIFs, each where his page puts it", () => {
    const all = readdirSync(join(process.cwd(), "..", "assets")).filter((n) => n.endsWith(".gif"));
    const shown = topics.flatMap((t) => t.gifs);
    expect(new Set(shown)).toEqual(new Set(all));
    for (const t of topics)
      for (const g of t.gifs)
        expect(
          t.sections.some((s) => pages[s.page].get(s.id)?.html.includes(`/tm/assets/${g}`)),
          `${t.id}: ${g}`,
        ).toBe(true);
  });
  it("has valid groups, related links and formula ids", () => {
    const fids = new Set(paperFormulas.map((f) => f.id));
    for (const t of topics) {
      expect(groups.some((g) => g.id === t.group)).toBe(true);
      for (const r of t.related) expect(topicById.has(r), `${t.id} → ${r}`).toBe(true);
      for (const id of t.formulas)
        expect(fids.has(id) || id.startsWith("code-"), `${t.id} → ${id}`).toBe(true);
    }
  });
  it("uses only registered symbols in the paper formulas", () => {
    const ids = new Set(symbols.map((s) => s.id));
    for (const f of paperFormulas) for (const s of f.symbols) expect(ids.has(s), `${f.id}: ${s}`).toBe(true);
  });
});
