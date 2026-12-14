// Every visual and demo in Austin's material, and what draws it live now:
//   visual -> topics -> his source functions/data -> plotDef id(s) -> status.
// Topics come from topics.ts (GIFs) and from the plotDefs' own `topics`.
import { plotDefById } from "./plots";
import { visualGroups } from "./plots-visuals";
import { topics } from "./topics";
import type { Visual } from "./visuals/types";

export type { Visual, VisualKind, VisualStatus } from "./visuals/types";

export interface VisualEntry extends Visual {
  topics: string[];
}

export const visuals: VisualEntry[] = visualGroups
  .flatMap((g) => g.visuals)
  .map((v) => ({
    ...v,
    topics: [
      ...new Set([
        ...topics.filter((t) => t.gifs.includes(v.id)).map((t) => t.id),
        ...v.plots.flatMap((p) => plotDefById.get(p)?.topics ?? []),
      ]),
    ],
  }));

export const visualByGif = new Map(visuals.filter((v) => v.kind === "gif").map((v) => [v.id, v]));
export const visualById = new Map(visuals.map((v) => [v.id, v]));

export const visualCounts = () => {
  const out: Record<string, number> = {};
  for (const v of visuals) out[`${v.kind}:${v.status}`] = (out[`${v.kind}:${v.status}`] ?? 0) + 1;
  return out;
};
