// Lighting and material for 3D plots: the plot's own default, then the user's global choice, then
// what they saved for that plot. View state only; it never changes a plotted value.
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_LOOK, type Look, type PlotSpec } from "./contract";

export type LookPatch = { light?: Partial<Look["light"]>; material?: Partial<Look["material"]> };

/** Later patches win, field by field. */
export function mergeLook(...patches: (LookPatch | null | undefined)[]): Look {
  const out: Look = { light: { ...DEFAULT_LOOK.light }, material: { ...DEFAULT_LOOK.material } };
  for (const p of patches) {
    if (!p) continue;
    Object.assign(out.light, p.light);
    Object.assign(out.material, p.material);
  }
  return out;
}

interface LookState {
  /** The user's default for every 3D plot, once they change anything. */
  global: Look | null;
  /** "Use for this plot": by spec id. */
  perPlot: Record<string, Look>;
  setGlobal: (l: Look | null) => void;
  setForPlot: (id: string, l: Look | null) => void;
}

export const useLookStore = create<LookState>()(
  persist(
    (set) => ({
      global: null,
      perPlot: {},
      setGlobal: (global) => set({ global }),
      setForPlot: (id, l) =>
        set((s) => {
          const perPlot = { ...s.perPlot };
          if (l) perPlot[id] = l;
          else delete perPlot[id];
          return { perPlot };
        }),
    }),
    { name: "tm-plot-look", version: 1 },
  ),
);

/** The look a plot shows: DEFAULT_LOOK, then `spec.look`, then the global choice, then this plot's own. */
export const resolveLook = (spec: Pick<PlotSpec, "id" | "look">, s: Pick<LookState, "global" | "perPlot">) =>
  mergeLook(spec.look, s.global, s.perPlot[spec.id]);

/**
 * A plot's look and how to change it. Edits go to the plot's own saved look when it has one, else
 * to the global default.
 */
export function usePlotLook(spec: Pick<PlotSpec, "id" | "look">) {
  const global = useLookStore((s) => s.global);
  const own = useLookStore((s) => s.perPlot[spec.id]);
  const { setGlobal, setForPlot } = useLookStore.getState();
  const look = mergeLook(spec.look, global, own);
  const set = (l: Look) => (own ? setForPlot(spec.id, l) : setGlobal(l));
  return {
    look,
    saved: !!own,
    set,
    /** Keep the current look for this plot only. */
    useForPlot: () => setForPlot(spec.id, look),
    forgetForPlot: () => setForPlot(spec.id, null),
    /** Back to the plot's own default for one section. */
    reset: (part: keyof Look) => set({ ...look, [part]: mergeLook(spec.look)[part] }),
  };
}
