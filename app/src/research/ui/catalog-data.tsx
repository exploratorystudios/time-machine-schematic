// Builds the catalog in the browser: his files are fetched untouched from /tm/ and parsed there.
import { useEffect, useState } from "react";
import { LAB_SCRIPTS, tmUrl } from "@/tm/runtime";
import { buildCatalog, type Catalog, catalogFiles, pageScripts } from "../catalog";
import { formulas, plotDefs, topics } from "../registry";
import { visuals } from "../visuals";

let pending: Promise<Catalog> | null = null;

async function fetchText(path: string): Promise<[string, string] | null> {
  try {
    const r = await fetch(tmUrl(path));
    return r.ok ? [path, await r.text()] : null;
  } catch {
    return null;
  }
}

export function loadCatalog(): Promise<Catalog> {
  pending ??= (async () => {
    const files: Record<string, string> = {};
    const take = async (paths: string[]) => {
      for (const hit of await Promise.all(paths.filter((p) => !(p in files)).map(fetchText)))
        if (hit) files[hit[0]] = hit[1];
    };
    const first = catalogFiles(plotDefs, LAB_SCRIPTS);
    await take(first);
    // Scripts his pages load themselves.
    await take([...new Set(first.flatMap((f) => (files[f] ? pageScripts(f, files[f]) : [])))]);
    return buildCatalog({ plotDefs, formulas, topics, visuals, labScripts: LAB_SCRIPTS, files });
  })();
  return pending;
}

export function useCatalog(): { catalog?: Catalog; error?: string } {
  const [state, setState] = useState<{ catalog?: Catalog; error?: string }>({});
  useEffect(() => {
    let live = true;
    loadCatalog().then(
      (catalog) => live && setState({ catalog }),
      (e: unknown) => live && setState({ error: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      live = false;
    };
  }, []);
  return state;
}
