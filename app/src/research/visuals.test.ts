// Every GIF in assets/ and every demo the groups derive from his files has an entry, and every
// entry points at plots that exist (or says why it has none).
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { plotDefById } from "./plots";
import { visualByGif, visuals } from "./visuals";

describe("visuals registry", () => {
  it("every GIF in assets/ has an entry", () => {
    const gifs = readdirSync(join(process.cwd(), "..", "assets")).filter((f) => f.endsWith(".gif"));
    expect(gifs.length).toBe(52);
    expect(gifs.filter((g) => !visualByGif.has(g))).toEqual([]);
  });

  it("ids are unique", () => {
    const ids = visuals.map((v) => v.id);
    expect(ids.length).toBe(new Set(ids).size);
  });

  it("live entries point at real plots and record what differs; others say why", () => {
    for (const v of visuals) {
      if (v.status === "live") {
        expect(v.plots.length, v.id).toBeGreaterThan(0);
        for (const p of v.plots) expect(plotDefById.has(p), `${v.id} -> ${p}`).toBe(true);
        expect(v.live, v.id).toBeTruthy();
        expect(Array.isArray(v.differences), v.id).toBe(true);
        for (const d of v.differences ?? [])
          expect(["cosmetic", "missing-feature", "value"], `${v.id}: ${JSON.stringify(d)}`).toContain(
            (d as { severity?: string }).severity,
          );
      } else {
        expect(v.plots, v.id).toEqual([]);
        expect(v.reason, v.id).toBeTruthy();
      }
    }
  });
});
