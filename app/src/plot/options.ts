import type { Param } from "./contract";

// "field layer (0 temporal field, 1 gravity, 2 magnetic energy)": numbered choices written into a label.
const NUMBERED = /^(.*?)\s*\(((?:\s*-?\d+\s+[^,()]+,)*\s*-?\d+\s+[^,()]+)\)\s*$/;

function fromLabel(p: Param) {
  const m = NUMBERED.exec(p.label);
  if (!m || (p.step ?? 1) !== 1) return undefined;
  const options = m[2]!.split(",").map((part) => {
    const [, v, label] = /^\s*(-?\d+)\s+(.+?)\s*$/.exec(part)!;
    return { value: Number(v), label: label! };
  });
  const covers =
    options.length === p.max - p.min + 1 && options.every((o) => o.value >= p.min && o.value <= p.max);
  return covers ? { label: m[1]!.trim(), options } : undefined;
}

/** A param's choices: its own `options`, else numbered choices spelled out in its label. */
export function paramOptions(p: Param): Param["options"] {
  return p.options?.length ? p.options : fromLabel(p)?.options;
}

/** The label to show beside the control (without the "(0 a, 1 b)" list when that became the options). */
export const paramLabel = (p: Param) => (p.options?.length ? p.label : (fromLabel(p)?.label ?? p.label));

export function optionLabel(p: Param, value: number): string | undefined {
  return paramOptions(p)?.find((o) => o.value === value)?.label;
}

/** "Interference · Slow ramp": the current choice of every option param, for a plot's subtitle. */
export function optionSummary(params: Param[] | undefined, values: Record<string, number>): string {
  return (params ?? [])
    .map((p) => optionLabel(p, values[p.id] ?? p.value))
    .filter(Boolean)
    .join(" · ");
}

/** A param that picks a layer gets the inspector's Layers quick-switch. */
export const isLayerParam = (p: Param) => /(^|[^a-z])layers?$/i.test(p.id) && !!paramOptions(p);
