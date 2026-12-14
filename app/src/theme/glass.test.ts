import { describe, expect, it } from "vitest";
import { DEFAULT_CUSTOM_PALETTE } from "@/stores/settings";
import { applyAppearance } from "./apply";
import {
  blurPx,
  findGlassMaterial,
  GLASS_MATERIALS,
  glassVars,
  readability,
  strengthCurve,
  toneOf,
} from "./glass";
import { findPalette } from "./palettes";

describe("strengthCurve", () => {
  it("is each material's own look at 50", () => {
    expect(strengthCurve(50)).toMatchObject({ blurScale: 1, fillScale: 1, on: 1 });
  });

  it("fades the blur in over the first 15% and caps both scales at 2x", () => {
    expect(strengthCurve(0).blurScale).toBe(0);
    expect(strengthCurve(0).fillScale).toBeCloseTo(0.35);
    expect(strengthCurve(7.5).on).toBeCloseTo(0.5);
    expect(strengthCurve(100)).toMatchObject({ blurScale: 2, fillScale: 2 });
  });

  it("never runs backwards", () => {
    let last = { blur: -1, fill: -1 };
    for (let s = 0; s <= 100; s++) {
      const blur = blurPx(10, s);
      const { fillScale } = strengthCurve(s);
      expect(blur).toBeGreaterThanOrEqual(last.blur);
      expect(fillScale).toBeGreaterThanOrEqual(last.fill);
      last = { blur, fill: fillScale };
    }
  });
});

describe("blurPx", () => {
  it("gives a thin material the readable 12px floor once glass is on", () => {
    expect(blurPx(10, 50)).toBeGreaterThanOrEqual(12);
    expect(blurPx(48, 50)).toBe(48);
  });
});

describe("readability", () => {
  it("needs no floor over an already bright light backdrop, and more over a dark one", () => {
    expect(readability({ lo: 0.8, mid: 0.85, hi: 0.9 }, false).floor).toBe(0);
    expect(readability({ lo: 0.2, mid: 0.3, hi: 0.4 }, false).floor).toBeGreaterThan(0.6);
  });

  it("raises dark panes' floor only when the backdrop is bright", () => {
    expect(readability({ lo: 0.01, mid: 0.02, hi: 0.05 }, true).floor).toBe(0);
    expect(readability({ lo: 0.4, mid: 0.6, hi: 0.8 }, true).floor).toBeGreaterThan(0.75);
  });

  it("takes quartiles", () => {
    expect(toneOf([0.4, 0.1, 0.3, 0.2])).toEqual({ lo: 0.2, mid: 0.3, hi: 0.4 });
  });
});

describe("glassVars", () => {
  const blueberry = findPalette("blueberry", DEFAULT_CUSTOM_PALETTE);

  it("keeps every fill under 96% and Clear without blur", () => {
    for (const m of GLASS_MATERIALS) {
      for (const dark of [false, true]) {
        const v = glassVars(m, 100, blueberry, dark);
        for (const key of ["--g-a-pane", "--g-a-raised", "--g-a-well"]) {
          expect(Number(v[key])).toBeLessThanOrEqual(0.96);
        }
      }
    }
    expect(glassVars(findGlassMaterial("clear"), 80, blueberry, false)["--g-blur"]).toBe("0px");
  });

  it("is set on the root for Glass and cleared for other styles", () => {
    const root = document.createElement("html");
    const base = { theme: "light", palette: "blueberry", customPalette: DEFAULT_CUSTOM_PALETTE } as const;
    applyAppearance({ ...base, style: "glass", glassMaterial: "frosted" }, root);
    expect(root.dataset.glass).toBe("frosted");
    expect(root.style.getPropertyValue("--g-blur")).toMatch(/px$/);
    applyAppearance({ ...base, style: "classic" }, root);
    expect(root.dataset.glass).toBeUndefined();
    expect(root.style.getPropertyValue("--g-blur")).toBe("");
  });
});
