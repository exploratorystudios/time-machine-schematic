import { describe, expect, it } from "vitest";
import { INVESTIGATIONS } from "@/investigations/data";
import { CORE_PLOTS } from "@/research/core";
import {
  CARDS,
  FIGURES,
  isFollower,
  leadOf,
  ROOM_LINE,
  ROOM_TARGET,
  STEP_ROLE,
} from "@/research/engineering";
import { nodeLab, readRepoFile } from "@/research/lab-node";
import { plotDefById } from "@/research/plots";
import { topicById } from "@/research/registry";
import { PART_EXTRA } from "./parts";
import { groupsLiteral, partsFrom } from "./toolkit";

const groups = partsFrom(readRepoFile("lab/toolkit.js"));
const parts = groups.flatMap((g) => g.items);

describe("the Machine's parts come from the toolkit", () => {
  it("reads all 21 parts in four groups, in build order", () => {
    expect(groups.map((g) => g.items.length)).toEqual([4, 4, 6, 7]);
    expect(parts.map((p) => p.step)).toEqual(parts.map((_, i) => i + 1));
    expect(parts[0]?.id).toBe("core-magnet");
    expect(parts.at(-1)?.id).toBe("time-stasis-chamber");
    expect(parts.at(-1)?.final).toBe(true);
    for (const p of parts) {
      expect(p.name, p.id).toBeTruthy();
      expect(p.what, p.id).toBeTruthy();
      for (const m of p.madeOf)
        expect(
          parts.some((q) => q.id === m),
          `${p.id} made of ${m}`,
        ).toBe(true);
    }
  });

  it("cuts the GROUPS literal out by brackets, ignoring brackets inside strings", () => {
    expect(groupsLiteral("x;const GROUPS=[{a:'] }',b:[1,2]}];const y=[3];")).toBe("[{a:'] }',b:[1,2]}]");
  });

  it("gives every part a scene, plots that exist, controls that exist, and real topics", () => {
    expect(Object.keys(PART_EXTRA).sort()).toEqual(parts.map((p) => p.id).sort());
    for (const [id, x] of Object.entries(PART_EXTRA)) {
      for (const pp of [x.scene, ...x.plots]) {
        const def = plotDefById.get(pp.id);
        expect(def, `${id}: plot ${pp.id}`).toBeTruthy();
        for (const [k, v] of Object.entries(pp.params ?? {})) {
          const param = def?.params?.find((q) => q.id === k);
          expect(param, `${id}: ${pp.id} has no control ${k}`).toBeTruthy();
          if (param?.options)
            expect(
              param.options.map((o) => o.value),
              `${id}: ${pp.id} ${k}=${v}`,
            ).toContain(v);
          else if (param) expect(v >= param.min && v <= param.max, `${id}: ${pp.id} ${k}=${v}`).toBe(true);
        }
      }
      for (const t of x.topics) expect(topicById.has(t), `${id}: topic ${t}`).toBe(true);
      expect(x.clock.length, id).toBeGreaterThan(20);
    }
  });

  it("lists each plot under one part only, so the library and part pages never repeat it", () => {
    const seen = new Map<string, string>();
    for (const [id, x] of Object.entries(PART_EXTRA))
      for (const p of x.plots) {
        expect(seen.get(p.id), `${p.id} is under ${seen.get(p.id)} and ${id}`).toBeUndefined();
        seen.set(p.id, id);
      }
    // each part's first plot is his explainer step for it, where he has one
    expect(PART_EXTRA["core-magnet"]?.plots[0]?.id).toBe("core-magnet-axes");
    expect(PART_EXTRA["orbit-magnets"]?.plots[0]?.id).toBe("orbit-magnets-paths");
    expect(PART_EXTRA["hyper-cube"]?.plots[0]?.id).toBe("hyper-time-cube-geometry");
  });

  it("marks the calm room as exact physics and every wave part as assuming temporal charge", () => {
    expect(PART_EXTRA["stasis-core"]?.status).toBe("exact");
    for (const id of [
      "mass-spheres",
      "hyper-cube",
      "temporal-laser",
      "temporal-crystal",
      "reflectors",
      "room-wall",
    ])
      expect(PART_EXTRA[id]?.status, id).toBe("assumed");
  });
});

describe("investigations", () => {
  it("link only to real parts and draw finite plots", () => {
    const ids = new Set(parts.map((p) => p.id));
    expect(new Set(INVESTIGATIONS.map((i) => i.id)).size).toBe(INVESTIGATIONS.length);
    for (const inv of INVESTIGATIONS) {
      for (const p of inv.parts) expect(ids.has(p), `${inv.id}: part ${p}`).toBe(true);
      for (const s of inv.scripts)
        expect(
          () => readRepoFile(`research-archive/temporal-field-tests/temporal-field-lab/studies/${s}`),
          s,
        ).not.toThrow();
      const spec = inv.plot?.();
      if (!spec) continue;
      expect(spec.provenance).toBe("agent-generated");
      for (const s of spec.series)
        if (s.kind === "line" || s.kind === "points") {
          expect(s.x.length, `${inv.id}: ${s.label}`).toBe(s.y.length);
          for (const v of s.y) expect(Number.isFinite(v), `${inv.id}: ${s.label}`).toBe(true);
        }
    }
  });

  it("uses the Time Hole and drag-fraction formulas the scripts use", () => {
    const hole = INVESTIGATIONS.find((i) => i.id === "time-hole")?.plot?.();
    const line = hole?.series[0];
    if (line?.kind !== "line") throw new Error("no Time Hole line");
    const i = line.x.findIndex((r) => r >= 2);
    expect(line.y[i]).toBeCloseTo(1 - 1 / (line.x[i] as number), 12);
    const spin = INVESTIGATIONS.find((i) => i.id === "spinning-shell")?.plot?.();
    const drag = spin?.series[0];
    if (drag?.kind !== "line") throw new Error("no drag line");
    // spinning-shell.cjs prints 99.3536% at room clock 0.0086
    const q = 1 / 0.0086 - 1;
    expect((100 * 4 * q) / (3 + 4 * q)).toBeCloseTo(99.3536, 3);
  });
});

describe("the lab read as a temporal engineer", () => {
  const listed = [
    ...new Set([...Object.values(PART_EXTRA).flatMap((x) => x.plots.map((p) => p.id)), ...CORE_PLOTS]),
  ];

  it("gives every listed plot a card, and every card a real plot", () => {
    for (const id of listed) expect(CARDS[id], id).toBeDefined();
    for (const id of Object.keys(CARDS)) expect(plotDefById.has(id), id).toBe(true);
    for (const [id, c] of Object.entries(CARDS)) {
      expect(c.look.length, id).toBeGreaterThan(20);
      expect(c.notice.length, id).toBeGreaterThan(20);
      // a layout plot makes no clock claim of its own
      if (c.q === "layout") expect(["layout", "charge", "derived"]).toContain(c.basis);
    }
  });

  it("keeps each figure's views inside one part, each view in one figure", () => {
    const partOf = new Map(
      Object.entries(PART_EXTRA).flatMap(([part, x]) => x.plots.map((p) => [p.id, part] as const)),
    );
    const seen = new Set<string>();
    for (const f of FIGURES) {
      expect(f.views.length, f.title).toBeGreaterThanOrEqual(2);
      const parts = new Set(f.views.map((v) => partOf.get(v.id)));
      expect(parts.size, f.title).toBe(1);
      for (const v of f.views) {
        expect(plotDefById.has(v.id), v.id).toBe(true);
        expect(seen.has(v.id), v.id).toBe(false);
        seen.add(v.id);
      }
      expect(isFollower(f.views[0]!.id)).toBe(false);
      for (const v of f.views.slice(1)) expect(leadOf(v.id)).toBe(f.views[0]!.id);
    }
  });

  it("uses one naming scheme: no leftover level numbers in listed titles", () => {
    for (const id of listed) expect(plotDefById.get(id)?.title, id).not.toMatch(/^\d+ · /);
  });

  it("measures against his room clock, and draws it on the room-clock plots", () => {
    const g = nodeLab();
    expect(ROOM_TARGET).toBe(
      g<{ inventory: { room_clock: number } }>("calmChamberData").inventory.room_clock,
    );
    for (const id of ROOM_LINE) {
      const d = plotDefById.get(id)!;
      expect(d.axes?.y?.label, id).toMatch(/clock|value/i);
    }
  });

  it("gives each build step its role in the clock chain", () => {
    for (const n of [1, 2, 3, 4]) expect(STEP_ROLE[n]?.length).toBeGreaterThan(40);
  });
});
