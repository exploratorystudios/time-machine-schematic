// The parts of the machine, read from the toolkit itself (lab/toolkit.js, its GROUPS list), so the app's
// Machine pages and the toolkit can never disagree about a part's name, text or numbers. GROUPS is plain
// data (strings, arrays, objects) inside the toolkit's script; it is cut out by bracket matching and
// evaluated on its own, without running the toolkit.
import { useEffect, useState } from "react";
import { tmUrl } from "@/tm/runtime";

export interface ToolkitPart {
  id: string;
  name: string;
  /** One line under the name. */
  line: string;
  /** What the toolkit's picture of it shows. */
  see: string;
  what: string;
  how: string;
  numbers: [string, string][];
  madeOf: string[];
  assumed: boolean;
  kind: "part" | "assembly";
  final: boolean;
  /** Section of the explainer it is written up in. */
  read?: string;
  /** 1-based place in the build. */
  step: number;
  group: string;
}
export interface ToolkitGroup {
  title: string;
  items: ToolkitPart[];
}

/** The `const GROUPS=[…]` literal of the toolkit's source, as text. */
export function groupsLiteral(src: string): string {
  const at = src.indexOf("const GROUPS=[");
  if (at < 0) throw new Error("toolkit.js: no GROUPS list");
  const start = src.indexOf("[", at);
  let depth = 0;
  let quote: string | null = null;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"' || c === "`") quote = c;
    else if (c === "[" || c === "{") depth++;
    else if (c === "]" || c === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error("toolkit.js: GROUPS list is not closed");
}

/** The toolkit's parts, in build order, numbered 1… as the toolkit numbers them. */
export function partsFrom(src: string): ToolkitGroup[] {
  const raw = new Function(`return ${groupsLiteral(src)}`)() as {
    title: string;
    items: Record<string, unknown>[];
  }[];
  let step = 0;
  return raw.map((g) => ({
    title: g.title.replace(/^\d+\s*·\s*/, ""),
    items: g.items.map((i) => ({
      id: String(i.id),
      name: String(i.name),
      line: String(i.line ?? ""),
      see: String(i.see ?? ""),
      what: String(i.what ?? ""),
      how: String(i.how ?? ""),
      numbers: (i.numbers as [string, string][]) ?? [],
      madeOf: (i.madeOf as string[]) ?? [],
      assumed: Boolean(i.assumed),
      kind: i.kind === "assembly" ? "assembly" : "part",
      final: Boolean(i.final),
      read: i.read as string | undefined,
      step: ++step,
      group: g.title.replace(/^\d+\s*·\s*/, ""),
    })),
  }));
}

let loading: Promise<ToolkitGroup[]> | null = null;
export function loadParts(): Promise<ToolkitGroup[]> {
  loading ??= fetch(tmUrl("lab/toolkit.js"))
    .then((r) => {
      if (!r.ok) throw new Error(`lab/toolkit.js: ${r.status}`);
      return r.text();
    })
    .then(partsFrom);
  return loading;
}

export function useParts(): { groups: ToolkitGroup[]; parts: ToolkitPart[]; error: string | null } {
  const [state, setState] = useState<{ groups: ToolkitGroup[]; error: string | null }>({
    groups: [],
    error: null,
  });
  useEffect(() => {
    let live = true;
    loadParts().then(
      (groups) => live && setState({ groups, error: null }),
      (e) => live && setState({ groups: [], error: String(e) }),
    );
    return () => {
      live = false;
    };
  }, []);
  return { ...state, parts: state.groups.flatMap((g) => g.items) };
}
