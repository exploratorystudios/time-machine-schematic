// Live plots that redraw his GIFs, toolkit demos, page sims and archive viewers (see visuals.ts).
import type { PlotDef } from "./plot-def";
import * as g1 from "./visuals/g1";
import * as g2 from "./visuals/g2";
import * as g3 from "./visuals/g3";
import * as g4 from "./visuals/g4";
import * as pg from "./visuals/pg";
import * as rc from "./visuals/rc";
import * as tka from "./visuals/tka";
import * as tkb from "./visuals/tkb";

export const visualGroups = [g1, g2, g3, g4, tka, tkb, pg, rc];
export const visualPlotDefs: PlotDef[] = visualGroups.flatMap((g) => g.defs);
