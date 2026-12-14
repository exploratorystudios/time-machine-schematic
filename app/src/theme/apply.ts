import type { CustomPalette, Theme } from "@/stores/settings";
import { findFontPack } from "./fonts";
import { DEFAULT_GLASS_MATERIAL, DEFAULT_GLASS_STRENGTH, findGlassMaterial, glassVars } from "./glass";
import { findPalette, paletteVars } from "./palettes";
import type { StyleId } from "./styles";

export interface Appearance {
  theme: Theme;
  palette: string;
  style: StyleId;
  customPalette: CustomPalette;
  fontPack?: string;
  glassMaterial?: string;
  glassStrength?: { light: number; dark: number };
}

const GLASS_VARS = [
  "--g-blur",
  "--g-sat",
  "--g-a-pane",
  "--g-a-raised",
  "--g-a-well",
  "--g-a-float",
  "--g-tone",
];
// WebKit and Firefox paint faint wide gradients in visible 8-bit steps, so the sheen is skipped there.
const UA = typeof navigator === "undefined" ? "" : navigator.userAgent;
const BANDS =
  UA.includes("Firefox/") ||
  (UA.includes("AppleWebKit/") && !["Chrome/", "Chromium/", "Edg/", "Android"].some((s) => UA.includes(s)));

const prefersDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;

/** Writes the palette variables, style and mode onto <html>. Cheap: no React involved. */
export function applyAppearance(a: Appearance, root: HTMLElement = document.documentElement) {
  const dark = a.theme === "dark" || (a.theme === "system" && prefersDark());
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
  root.dataset.style = a.style;
  root.dataset.palette = a.palette;
  const palette = findPalette(a.palette, a.customPalette);
  for (const [name, value] of Object.entries(paletteVars(palette))) {
    root.style.setProperty(name, value);
  }
  // "Style default" removes them, falling back to the style's --font-ui and --font-code.
  const font = findFontPack(a.fontPack ?? "style");
  for (const [name, value] of [
    ["--font-pack-ui", font.ui],
    ["--font-pack-code", font.mono],
  ] as const) {
    if (value) root.style.setProperty(name, value);
    else root.style.removeProperty(name);
  }

  if (a.style === "glass") {
    const material = findGlassMaterial(a.glassMaterial ?? DEFAULT_GLASS_MATERIAL);
    const strength = (a.glassStrength ?? DEFAULT_GLASS_STRENGTH)[dark ? "dark" : "light"];
    root.dataset.glass = material.id;
    root.toggleAttribute("data-glass-banding", BANDS);
    for (const [name, value] of Object.entries(glassVars(material, strength, palette, dark))) {
      root.style.setProperty(name, value);
    }
  } else {
    delete root.dataset.glass;
    for (const name of GLASS_VARS) root.style.removeProperty(name);
  }
}
