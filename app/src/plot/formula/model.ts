// Read-only access to Austin's model from a typed formula: `fieldLab.coefficient`,
// `fieldLab.dipoleLag(r)`. Only the top-level objects his lab scripts declare can be reached, only
// their own numbers and functions, and nothing that by its name changes state.
import { loadResearch, research } from "@/tm/runtime";
import { FormulaError, type ModelLookup } from "./parse";

/** The objects his lab scripts declare (LAB_SCRIPTS), the only names a formula may reach into. */
export const MODEL_OBJECTS = [
  "fieldLab",
  "labCamera",
  "orbitLab",
  "levelEight",
  "clockDesigns",
  "temporalSources",
  "labReadings",
  "temporalResearch",
  "chamberBeam",
  "emittedPulse",
  "temporalCrystal",
  "stasisShells",
  "stasisFocus",
  "calmChamber",
] as const;
const OBJECTS = new Set<string>(MODEL_OBJECTS);

/** Members whose names say they change the model, never offered or called. */
export const MUTATING =
  /^(set|reset|init|load|update|apply|start|stop|clear|add|remove|push|pop|create|run|step|tick|configure|register|toggle|install|attach|detach|mount|draw|render)/i;
const BLOCKED = new Set([
  "constructor",
  "prototype",
  "__proto__",
  "toString",
  "valueOf",
  "call",
  "apply",
  "bind",
]);

export function modelLookup(get: (name: string) => unknown = research): ModelLookup {
  return (obj, member) => {
    const name = `${obj}.${member}`;
    if (!OBJECTS.has(obj)) throw new FormulaError(`${obj} isn't one of his model objects.`);
    if (BLOCKED.has(member) || MUTATING.test(member))
      throw new FormulaError(`${name} changes his model, so formulas can't call it.`);
    let o: unknown;
    try {
      o = get(obj);
    } catch {
      throw new FormulaError(`${obj} isn't loaded.`);
    }
    if (!o || typeof o !== "object" || !Object.hasOwn(o, member))
      throw new FormulaError(`${obj} has no ${member}.`);
    const v = (o as Record<string, unknown>)[member];
    if (typeof v === "number") return v;
    if (typeof v === "function") return (...a: number[]) => (v as (...a: number[]) => unknown).apply(o, a);
    throw new FormulaError(`${name} isn't a number or a function.`);
  };
}

export interface ModelEntry {
  /** "fieldLab.dipoleLag" */
  name: string;
  kind: "function" | "number";
  /** His signature when the catalog has it, else the parameter names read off the function. */
  signature?: string;
  /** His comment, verbatim, when the catalog has it. */
  comment?: string | null;
}

// The research session's catalog (research/catalog.ts) gives his signatures and comments when it
// is present and exposes a built catalog; without it the list comes from the loaded objects alone.
const catalogMods = import.meta.glob<Record<string, unknown>>("../../research/catalog.ts");

type CatFn = { name: string; signature?: string; comment?: string | null };
async function catalogFunctions(): Promise<CatFn[]> {
  const load = Object.values(catalogMods)[0];
  if (!load) return [];
  try {
    const mod = await load();
    const cat = (mod.catalog ??
      (typeof mod.getCatalog === "function" ? await mod.getCatalog() : undefined)) as
      | { functions?: CatFn[] }
      | undefined;
    return Array.isArray(cat?.functions) ? cat.functions : [];
  } catch {
    return [];
  }
}

const params = (f: unknown) => {
  const m = /^[^(]*\(([^)]*)\)/.exec(String(f));
  return m ? `(${m[1]!.replace(/\s+/g, " ").trim()})` : "()";
};

let listing: Promise<ModelEntry[]> | null = null;

/** Every member a formula may use, for autocomplete. Loads his lab scripts the first time. */
export function modelEntries(): Promise<ModelEntry[]> {
  listing ??= (async () => {
    await loadResearch();
    const cat = new Map((await catalogFunctions()).map((f) => [f.name, f]));
    const out: ModelEntry[] = [];
    for (const obj of MODEL_OBJECTS) {
      let o: unknown;
      try {
        o = research(obj);
      } catch {
        continue;
      }
      if (!o || typeof o !== "object") continue;
      for (const [k, v] of Object.entries(o)) {
        if (BLOCKED.has(k) || MUTATING.test(k)) continue;
        const name = `${obj}.${k}`;
        const c = cat.get(name);
        if (typeof v === "function")
          out.push({ name, kind: "function", signature: c?.signature ?? params(v), comment: c?.comment });
        else if (typeof v === "number") out.push({ name, kind: "number" });
      }
    }
    return out;
  })();
  listing.catch(() => {
    listing = null;
  });
  return listing;
}
