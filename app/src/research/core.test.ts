import { describe, expect, it } from "vitest";
import { decodeParams } from "@/plot/workspace/url";
import { CORE_PLOTS, FOLDED_IDS, legacyPlot } from "./core";
import { allPlotDefs, plotDefs } from "./plots";

describe("core simulations", () => {
  it("every id is a registered plot, listed once", () => {
    const ids = new Set(plotDefs.map((d) => d.id));
    expect(CORE_PLOTS.filter((id) => !ids.has(id))).toEqual([]);
    expect(new Set(CORE_PLOTS).size).toBe(CORE_PLOTS.length);
  });

  it("retired layer plots land on the level scene with their style and layer", () => {
    expect(legacyPlot("toolkit-layer-gravity-well")).toEqual({
      id: "toolkit-level-scene",
      p: "style:4,layer:0",
    });
    expect(legacyPlot("toolkit-layer-magnetic-interference-slices-3d")?.p).toBe("style:3,layer:2");
    expect(legacyPlot("toolkit-level-scene")).toBeUndefined();
  });

  it("folded ids are gone and open a listed plot with an existing menu value", () => {
    const all = new Map(allPlotDefs.map((d) => [d.id, d]));
    const listed = new Set(plotDefs.map((d) => d.id));
    expect(FOLDED_IDS.length).toBe(15 + 4 + 6 + 3 + 7);
    for (const id of FOLDED_IDS) {
      expect(all.has(id), id).toBe(false);
      const m = legacyPlot(id);
      expect(listed.has(m?.id ?? ""), id).toBe(true);
      const params = all.get(m?.id ?? "")?.params ?? [];
      for (const [k, v] of Object.entries(decodeParams(m?.p))) {
        const q = params.find((x) => x.id === k);
        expect(
          q?.options?.some((o) => o.value === v),
          `${id} ${k}:${v}`,
        ).toBe(true);
      }
    }
  });
});
