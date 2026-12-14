// "Your formulas": what people type in the Plot workspace's formula bar. Kept apart from Austin's
// registry and the agent's plots.
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { UserFormula } from "./spec";

interface FormulaState {
  formulas: UserFormula[];
  save: (f: UserFormula) => void;
  remove: (id: string) => void;
}

export const useUserFormulas = create<FormulaState>()(
  persist(
    (set) => ({
      formulas: [],
      save: (f) =>
        set((s) => {
          const next = { ...f, updatedAt: Date.now() };
          const i = s.formulas.findIndex((x) => x.id === f.id);
          return {
            formulas: i < 0 ? [next, ...s.formulas] : s.formulas.map((x, j) => (j === i ? next : x)),
          };
        }),
      remove: (id) => set((s) => ({ formulas: s.formulas.filter((f) => f.id !== id) })),
    }),
    { name: "tm-user-formulas", version: 1 },
  ),
);

export const newFormulaId = () => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function blankFormula(expr = ""): UserFormula {
  const now = Date.now();
  return {
    id: newFormulaId(),
    title: "",
    expr,
    axes: [],
    ranges: {},
    params: {},
    createdAt: now,
    updatedAt: now,
  };
}
