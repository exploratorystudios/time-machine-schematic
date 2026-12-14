import { LIGHT, type Theme } from "./layout2d";

let probe: CanvasRenderingContext2D | null | undefined;
/** Any CSS color (oklch, var-resolved) to #rrggbb, via a 1px canvas. */
export function toHex(css: string, fallback = "#888780"): string {
  if (!css) return fallback;
  if (/^#[0-9a-f]{6}$/i.test(css)) return css;
  if (probe === undefined) {
    const c = typeof document !== "undefined" ? document.createElement("canvas") : null;
    if (c) c.width = c.height = 1;
    probe = c?.getContext("2d", { willReadFrequently: true }) ?? null;
  }
  if (!probe) return fallback;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = fallback;
  probe.fillStyle = css;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
  if (!a) return fallback;
  return `#${[r, g, b].map((v) => v!.toString(16).padStart(2, "0")).join("")}`;
}

/** The app's current theme colors, read from CSS variables on `el`. */
export function appTheme(el: Element | null): Theme {
  if (!el || typeof getComputedStyle === "undefined") return LIGHT;
  const cs = getComputedStyle(el);
  const v = (name: string, fb: string) => toHex(cs.getPropertyValue(name).trim(), fb);
  const bg = v("--surface", LIGHT.bg);
  const ink = v("--ink", LIGHT.ink);
  const muted = v("--ink-muted", LIGHT.muted);
  const line = v("--line", LIGHT.grid);
  return { bg, ink, muted, grid: mix(line, bg, 0.35), frame: v("--line-strong", LIGHT.frame) };
}

function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
  const x = p(a);
  const y = p(b);
  return `#${x
    .map((v, i) =>
      Math.round(v + (y[i]! - v) * t)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}
