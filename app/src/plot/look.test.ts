import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_LOOK, MATERIAL_PRESETS } from "./contract";
import { toPlotJSON } from "./data";
import { mergeLook, resolveLook, useLookStore, usePlotLook } from "./look";

const spec = { id: "s3", look: { material: { glow: 0.5 } } };

describe("plot look", () => {
  beforeEach(() => useLookStore.setState({ global: null, perPlot: {} }));

  it("merges default, then the plot's own, then the user's default, then the per-plot choice", () => {
    expect(mergeLook()).toEqual(DEFAULT_LOOK);
    expect(resolveLook(spec, { global: null, perPlot: {} }).material.glow).toBe(0.5);
    const global = mergeLook({ material: { glow: 0.1, shine: 0.9 } });
    expect(resolveLook(spec, { global, perPlot: {} }).material).toMatchObject({ glow: 0.1, shine: 0.9 });
    const own = mergeLook({ material: MATERIAL_PRESETS.Glass });
    expect(resolveLook(spec, { global, perPlot: { s3: own } }).material.glass).toBe(0.75);
    expect(resolveLook({ id: "other" }, { global, perPlot: { s3: own } }).material.glass).toBe(0);
  });

  it("does not let a merge change DEFAULT_LOOK", () => {
    mergeLook({ light: { intensity: 2 } });
    expect(DEFAULT_LOOK.light.intensity).toBe(1);
  });

  it("edits the global default until a plot has its own, then that plot only", () => {
    const { result } = renderHook(() => usePlotLook(spec));
    act(() =>
      result.current.set({ ...result.current.look, light: { ...result.current.look.light, intensity: 1.6 } }),
    );
    expect(useLookStore.getState().global?.light.intensity).toBe(1.6);
    act(() => result.current.useForPlot());
    expect(result.current.saved).toBe(true);
    act(() => result.current.set({ ...result.current.look, material: MATERIAL_PRESETS.Metal! }));
    expect(useLookStore.getState().perPlot.s3?.material.metal).toBe(1);
    expect(useLookStore.getState().global?.material.metal).toBe(0);
    act(() => result.current.reset("material"));
    expect(result.current.look.material).toEqual({ ...DEFAULT_LOOK.material, glow: 0.5 });
    act(() => result.current.forgetForPlot());
    expect(result.current.saved).toBe(false);
    expect(result.current.look.light.intensity).toBe(1.6);
  });

  it("persists under its own storage key", () => {
    act(() => useLookStore.getState().setGlobal(mergeLook({ material: { shine: 0.2 } })));
    const raw = JSON.parse(localStorage.getItem("tm-plot-look") ?? "{}");
    expect(raw.state.global.material.shine).toBe(0.2);
  });

  it("carries the look into saved 3D plots only", () => {
    const base = { id: "p", title: "P", axes: { x: { label: "x" }, y: { label: "y" } }, series: [] };
    const look = mergeLook({ material: MATERIAL_PRESETS.Gloss });
    expect(toPlotJSON({ ...base, dims: 3 }, undefined, 0, look).look).toEqual(look);
    expect(toPlotJSON({ ...base, dims: 2 }, undefined, 0, look).look).toBeUndefined();
  });
});
