import { GREY, type SymbolId } from "./contract";

export interface SymHit {
  id: SymbolId;
  body: string;
  start: number;
  end: number;
}

/** Reads one `{...}` group at `i` (after optional spaces); returns its inside and the index after it. */
function group(s: string, i: number): [string, number] | null {
  while (s[i] === " ") i++;
  if (s[i] !== "{") return null;
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === "\\") {
      j++;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return [s.slice(i + 1, j), j + 1];
  }
  return null;
}

/** Top-level `\sym{id}{tex}` occurrences, in order. Nested ones are inside `body`. */
export function parseSym(tex: string): SymHit[] {
  const out: SymHit[] = [];
  const re = /\\sym(?![A-Za-z])/g;
  for (let m = re.exec(tex); m; m = re.exec(tex)) {
    const a = group(tex, m.index + 4);
    const b = a && group(tex, a[1]);
    if (!a || !b) continue;
    out.push({ id: a[0].trim(), body: b[0], start: m.index, end: b[1] });
    re.lastIndex = b[1];
  }
  return out;
}

/** Every symbol id used anywhere in `tex`, nested ones included, first appearance first. */
export function symIds(tex: string): SymbolId[] {
  const ids: SymbolId[] = [];
  const walk = (s: string) => {
    for (const h of parseSym(s)) {
      if (!ids.includes(h.id)) ids.push(h.id);
      walk(h.body);
    }
  };
  walk(tex);
  return ids;
}

/** Ids as KaTeX `\htmlData` values and DOM `data-sym`: anything outside [\w.:-] is escaped. */
export function symKey(id: SymbolId): string {
  return id.replace(/[^\w.:-]/g, (c) => `~${c.charCodeAt(0).toString(16)}~`);
}

/** Rewrites `\sym{id}{tex}` into plain KaTeX: a data-sym wrapper and the symbol's color (gray if unassigned). */
export function symToKatex(tex: string, colors: Record<SymbolId, string> = {}): string {
  let out = "";
  let at = 0;
  for (const h of parseSym(tex)) {
    out += tex.slice(at, h.start);
    out += `\\htmlData{sym=${symKey(h.id)}}{\\textcolor{${colors[h.id] ?? GREY}}{${symToKatex(h.body, colors)}}}`;
    at = h.end;
  }
  return out + tex.slice(at);
}

/** Strips `\sym` wrappers, keeping the bare tex (for exporters that can't color). */
export function stripSym(tex: string): string {
  let out = "";
  let at = 0;
  for (const h of parseSym(tex)) {
    out += `${tex.slice(at, h.start)}{${stripSym(h.body)}}`;
    at = h.end;
  }
  return out + tex.slice(at);
}
