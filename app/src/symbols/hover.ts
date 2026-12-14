import { create } from "zustand";
import type { SymbolId } from "./contract";

/** The symbol under the pointer anywhere in the app: key rows, formulas, code and plot series all follow it. */
export const useSymbolHover = create<{ id: SymbolId | null; set: (id: SymbolId | null) => void }>((set) => ({
  id: null,
  set: (id) => set({ id }),
}));
