import { describe, expect, it } from "vitest";
import { BAYER4, bayer, dither, ditherLevel } from "./dither";
import {
  countSand,
  createHourglass,
  FLIP_FRAMES,
  H,
  Rewind,
  recordCycle,
  sandAbove,
  step,
  W,
} from "./hourglass";
import { isSelectKey, menuMove } from "./menu";

describe("start menu keys", () => {
  it("moves down and up, wrapping at both ends", () => {
    expect(menuMove(0, "ArrowDown", 4)).toBe(1);
    expect(menuMove(3, "ArrowDown", 4)).toBe(0);
    expect(menuMove(0, "ArrowUp", 4)).toBe(3);
    expect(menuMove(2, "ArrowUp", 4)).toBe(1);
  });

  it("takes w/s and j/k like the arrows, and Home/End", () => {
    expect(menuMove(1, "s", 5)).toBe(menuMove(1, "ArrowDown", 5));
    expect(menuMove(1, "j", 5)).toBe(2);
    expect(menuMove(1, "w", 5)).toBe(0);
    expect(menuMove(1, "k", 5)).toBe(0);
    expect(menuMove(3, "Home", 5)).toBe(0);
    expect(menuMove(1, "End", 5)).toBe(4);
  });

  it("leaves the cursor alone on other keys, but keeps it inside a list that shrank", () => {
    expect(menuMove(2, "x", 5)).toBe(2);
    expect(menuMove(7, "x", 5)).toBe(4);
    expect(menuMove(3, "ArrowDown", 0)).toBe(0);
  });

  it("opens on Enter or Space only", () => {
    expect(isSelectKey("Enter")).toBe(true);
    expect(isSelectKey(" ")).toBe(true);
    expect(isSelectKey("ArrowDown")).toBe(false);
  });
});

describe("ordered dither", () => {
  it("uses a Bayer matrix holding each of 0..15 once", () => {
    expect([...BAYER4.flat()].sort((a, b) => a - b)).toEqual([...Array(16).keys()]);
  });

  it("gives thresholds strictly between 0 and 1 that repeat every 4 pixels", () => {
    for (let y = -4; y < 8; y++)
      for (let x = -4; x < 8; x++) {
        const t = bayer(x, y);
        expect(t).toBeGreaterThan(0);
        expect(t).toBeLessThan(1);
        expect(bayer(x + 4, y - 4)).toBe(t);
      }
  });

  it("lights the share of pixels the value asks for", () => {
    const lit = (v: number) => {
      let n = 0;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (dither(v, x, y)) n++;
      return n;
    };
    expect(lit(0)).toBe(0);
    expect(lit(1)).toBe(16);
    expect(lit(0.5)).toBe(8);
    expect(lit(0.25)).toBe(4);
    expect(lit(Number.NaN)).toBe(0);
    expect(lit(7)).toBe(16);
  });

  it("only ever picks one of the two steps around the value", () => {
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        expect([1, 2]).toContain(ditherLevel(0.4, x, y, 5)); // 0.4 * 4 = 1.6
        expect(ditherLevel(0.5, x, y, 5)).toBe(2);
        expect(ditherLevel(0.9, x, y, 1)).toBe(0);
      }
  });
});

describe("hourglass sand", () => {
  it("starts with the sand in the top bulb", () => {
    const g = createHourglass();
    expect(g.sand.length).toBe(W * H);
    expect(countSand(g)).toBeGreaterThan(200);
    expect(sandAbove(g)).toBe(countSand(g));
  });

  it("drains without losing a grain, then flips and starts over", () => {
    const g = createHourglass();
    const grains = countSand(g);
    let drained = -1;
    let flipped = -1;
    for (let i = 0; i < 20_000 && flipped < 0; i++) {
      step(g);
      expect(countSand(g)).toBe(grains);
      if (drained < 0 && sandAbove(g) === 0) drained = i;
      if (drained >= 0 && g.flip === 0 && sandAbove(g) === grains) flipped = i;
    }
    expect(drained).toBeGreaterThan(0);
    expect(flipped).toBeGreaterThan(drained);
    expect(flipped - drained).toBeLessThan(FLIP_FRAMES + 120);
  });
});

describe("hourglass rewind", () => {
  const cycle = recordCycle();
  const grains = cycle.first.reduce((n, v) => n + v, 0);
  const above = (sand: Uint8Array) => {
    let n = 0;
    for (let i = 0; i < (H / 2) * W; i++) n += sand[i]!;
    return n;
  };

  it("records a whole cycle that starts and ends edge-on", () => {
    expect(cycle.flips[0]).toBe(FLIP_FRAMES / 2);
    expect(cycle.flips[cycle.frames - 1]).toBe(FLIP_FRAMES / 2 - 1);
    expect(cycle.last.reduce((n, v) => n + v, 0)).toBe(grains);
  });

  it("plays the recording backwards exactly, grain for grain", () => {
    const film = new Rewind(cycle);
    expect(above(film.glass.sand)).toBeLessThan(grains * 0.05);
    let lowest = grains;
    while (film.frame > 0) {
      film.step();
      expect(countSand(film.glass)).toBe(grains);
      lowest = Math.min(lowest, above(film.glass.sand));
    }
    // Back at the start of the recording: the sand is in the top bulb again, exactly as recorded.
    expect(film.glass.sand).toEqual(cycle.first);
    expect(above(film.glass.sand)).toBeGreaterThan(grains * 0.95);
    film.step();
    expect(film.glass.sand).toEqual(cycle.last);
  });

  it("falls with gravity: free-falling grains speed up", () => {
    const g = createHourglass();
    let fastest = 0;
    for (let i = 0; i < 400; i++) {
      step(g);
      for (const v of g.vel) fastest = Math.max(fastest, v);
    }
    expect(fastest).toBeGreaterThan(1.5);
  });
});
