// Plots that are not in any library (an archive data file, a demo) still open in the workspace: the
// PlotView that shows one hands its spec over here, for this session only.
import type { PlotSpec } from "../contract";

const specs = new Map<string, PlotSpec>();

export const adhocKey = (id: string) => `adhoc:${id}`;

export function stashSpec(spec: PlotSpec): string {
  const key = adhocKey(spec.id);
  specs.set(key, spec);
  return key;
}

export const stashedSpec = (key: string) => specs.get(key);
