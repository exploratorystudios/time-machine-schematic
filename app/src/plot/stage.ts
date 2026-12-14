// The room a plot sits in: background, the 3D box, grid lines on surfaces. View state
// shared by every plot, kept across sessions.
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Theme } from "./layout2d";

export type Background = "dark" | "light";

/** A black room: dim grid and frame so lit marks and glow carry the picture. */
export const DARK: Theme = {
  bg: "#000000",
  ink: "#e6e6e3",
  muted: "#9c9b96",
  grid: "#1c1e23",
  frame: "#3b3e46",
};

export const STAGE_LIGHT: Theme = {
  bg: "#ffffff",
  ink: "#1f1f1e",
  muted: "#5f5e5a",
  grid: "#e6e5e0",
  frame: "#b4b2a9",
};

export interface Stage {
  background: Background;
  /** The 3D box: edges, grid walls, ticks and axis titles. */
  box: boolean;
  /** Grid lines drawn on 3D surfaces. */
  surfaceGrid: boolean;
}

interface StageState extends Stage {
  set: (p: Partial<Stage>) => void;
}

export const useStage = create<StageState>()(
  persist(
    (set) => ({
      background: "dark",
      box: true,
      surfaceGrid: false,
      set: (p) => set(p),
    }),
    { name: "tm-plot-stage", version: 1 },
  ),
);

export const stageTheme = (b: Background): Theme => (b === "dark" ? DARK : STAGE_LIGHT);
