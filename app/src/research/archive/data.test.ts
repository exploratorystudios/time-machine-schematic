import { describe, expect, it } from "vitest";
import { readRepoFile } from "../lab-node";
import { ARCHIVE_FILES, jsonToPlots, parseCsv, tableToPlots } from "./data";

describe("archive data plots", () => {
  it("lists the archive from the integrity manifest", () => {
    expect(ARCHIVE_FILES.length).toBeGreaterThan(300);
    expect(ARCHIVE_FILES).toContain(
      "research-archive/temporal-field-tests/temporal-field-lab/temporal-report-2026-12-12.md",
    );
  });
  it("plots every CSV with his numbers unchanged", () => {
    const csvs = ARCHIVE_FILES.filter((f) => f.endsWith(".csv"));
    let plotted = 0;
    for (const f of csvs) {
      const t = parseCsv(readRepoFile(f));
      if (!t) continue;
      const plots = tableToPlots(f, f, t);
      if (!plots.length) continue;
      plotted++;
      const s = plots[0]?.series[0];
      if (s?.kind !== "line") throw new Error("expected line");
      // first and last drawn points are his first and last rows, exactly
      const yi = t.columns.indexOf(s.label);
      const first = t.groups?.[0];
      const rows =
        t.groups && new Set(t.groups).size > 1 && new Set(t.groups).size <= 12
          ? t.rows.filter((_, i) => t.groups?.[i] === first)
          : t.rows;
      expect(s.y[0]).toBe(rows[0]?.[yi]);
      expect(s.y[s.y.length - 1]).toBe(rows[rows.length - 1]?.[yi]);
    }
    expect(plotted).toBeGreaterThan(5);
  });
  it("finds plottable shapes in results JSON", () => {
    const jsons = ARCHIVE_FILES.filter((f) => f.endsWith("_results.json"));
    const n = jsons.filter((f) => jsonToPlots(f, f, JSON.parse(readRepoFile(f))).length > 0).length;
    expect(n).toBeGreaterThan(0);
  });
});
