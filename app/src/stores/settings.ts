import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_ICON_SET, type IconSetId } from "@/components/icons";
import { DEFAULT_FONT_PACK } from "@/theme/fonts";
import { DEFAULT_GLASS_MATERIAL, DEFAULT_GLASS_STRENGTH, type GlassMaterialId } from "@/theme/glass";
import { DEFAULT_PALETTE, type Palette } from "@/theme/palettes";
import { DEFAULT_STYLE, type StyleId } from "@/theme/styles";

export type Theme = "light" | "dark" | "system";
export type AppearanceTab = "style" | "colors" | "icons" | "fonts";
export type CustomPalette = Omit<Palette, "id" | "name">;

interface SettingsState {
  theme: Theme;
  palette: string;
  style: StyleId;
  customPalette: CustomPalette;
  iconSet: IconSetId;
  fontPack: string;
  glassMaterial: GlassMaterialId;
  /** 0-100 per mode; 50 is each material's own look. */
  glassStrength: { light: number; dark: number };
  appearanceTab: AppearanceTab;
  sidebarCollapsed: boolean;
  inspectorOpen: boolean;
  /** Sidebar entries (by route) the user has hidden; the pages still open by URL. */
  hiddenNav: string[];
  setTheme: (theme: Theme) => void;
  setPalette: (palette: string) => void;
  setStyle: (style: StyleId) => void;
  setCustomPalette: (patch: Partial<CustomPalette>) => void;
  setIconSet: (iconSet: IconSetId) => void;
  setFontPack: (fontPack: string) => void;
  setGlassMaterial: (glassMaterial: GlassMaterialId) => void;
  setGlassStrength: (mode: "light" | "dark", value: number) => void;
  setAppearanceTab: (tab: AppearanceTab) => void;
  toggleSidebar: () => void;
  toggleInspector: () => void;
  toggleNavHidden: (to: string) => void;
}

export const DEFAULT_CUSTOM_PALETTE: CustomPalette = {
  hue: 200,
  chroma: 0.14,
  hue2: 280,
  neutralChroma: 0.01,
};

/** Hidden until asked for: the notebook and the two dev tools. */
export const DEFAULT_HIDDEN_NAV = ["/notes", "/ui", "/prototype"];

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: "system",
      palette: DEFAULT_PALETTE,
      style: DEFAULT_STYLE,
      customPalette: DEFAULT_CUSTOM_PALETTE,
      iconSet: DEFAULT_ICON_SET,
      fontPack: DEFAULT_FONT_PACK,
      glassMaterial: DEFAULT_GLASS_MATERIAL,
      glassStrength: DEFAULT_GLASS_STRENGTH,
      appearanceTab: "colors",
      sidebarCollapsed: false,
      inspectorOpen: true,
      hiddenNav: DEFAULT_HIDDEN_NAV,
      setTheme: (theme) => set({ theme }),
      setPalette: (palette) => set({ palette }),
      setStyle: (style) => set({ style }),
      setCustomPalette: (patch) => set((s) => ({ customPalette: { ...s.customPalette, ...patch } })),
      setIconSet: (iconSet) => set({ iconSet }),
      setFontPack: (fontPack) => set({ fontPack }),
      setGlassMaterial: (glassMaterial) => set({ glassMaterial }),
      setGlassStrength: (mode, value) =>
        set((s) => ({
          glassStrength: { ...s.glassStrength, [mode]: Math.round(Math.min(100, Math.max(0, value))) },
        })),
      setAppearanceTab: (appearanceTab) => set({ appearanceTab }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      toggleInspector: () => set((s) => ({ inspectorOpen: !s.inspectorOpen })),
      toggleNavHidden: (to) =>
        set((s) => ({
          hiddenNav: s.hiddenNav.includes(to) ? s.hiddenNav.filter((x) => x !== to) : [...s.hiddenNav, to],
        })),
    }),
    {
      name: "settings",
      version: 2,
      // v1 had only theme and sidebarCollapsed; the new fields take their defaults.
      migrate: (persisted, version) =>
        (version < 2 ? { ...(persisted as object) } : persisted) as SettingsState,
    },
  ),
);
