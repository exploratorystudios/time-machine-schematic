import { create } from "zustand";

export type Pt = [number, number];

/** A path being clicked out on a 2D plot (Analyze → Draw), by spec id. `done` counts finished paths. */
export const usePathDraw = create<{
  id: string | null;
  pts: Pt[];
  done: number;
  start: (id: string) => void;
  add: (p: Pt) => void;
  finish: () => void;
  cancel: () => void;
}>((set) => ({
  id: null,
  pts: [],
  done: 0,
  start: (id) => set({ id, pts: [] }),
  add: (p) => set((s) => ({ pts: [...s.pts, p] })),
  finish: () => set((s) => ({ id: null, done: s.done + 1 })),
  cancel: () => set({ id: null, pts: [] }),
}));

export const formatPath = (ps: Pt[]) =>
  ps.map(([x, y]) => `${+x.toPrecision(5)},${+y.toPrecision(5)}`).join("; ");
