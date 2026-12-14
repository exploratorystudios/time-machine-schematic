// His viewer-private functions, run as he wrote them. lab/viewer.js drives the page's DOM, so it is
// not loaded as a whole; instead a named top-level function (or const) is cut out of the unmodified
// file by brace matching, together with every other top-level declaration of that file it refers
// to (recursively), and evaluated in a closure where his lab globals resolve as on his page. No
// character of his text is changed: the program is his declarations, in file order, inside
// `(() => { … return name; })()`.

/** The file whose private functions PlotDef.his names. */
export const HIS_FILE = "lab/viewer.js";

export interface Decl {
  name: string;
  /** His text, byte for byte: `function name(…){…}` or the declarator `name=…`. */
  text: string;
  keyword: "function" | "const" | "let" | "var";
  start: number;
  end: number;
}

const ID = /[A-Za-z_$][\w$]*/y;
const isId = (c: string | undefined) => !!c && /[\w$]/.test(c);

/**
 * Index just past the string, template, comment or regex starting at `i`, or -1 when `i` starts
 * none of them. `prev` is the last significant character before `i` (for regex detection).
 */
function skipLiteral(s: string, i: number, prev: string): number {
  const c = s[i];
  if (c === "/" && s[i + 1] === "/") {
    const e = s.indexOf("\n", i);
    return e < 0 ? s.length : e;
  }
  if (c === "/" && s[i + 1] === "*") {
    const e = s.indexOf("*/", i + 2);
    return e < 0 ? s.length : e + 2;
  }
  if (c === "'" || c === '"') {
    let j = i + 1;
    while (j < s.length && s[j] !== c) j += s[j] === "\\" ? 2 : 1;
    return j + 1;
  }
  if (c === "`") {
    let j = i + 1;
    while (j < s.length && s[j] !== "`") {
      if (s[j] === "\\") j += 2;
      else if (s[j] === "$" && s[j + 1] === "{") j = matchClose(s, j + 1) + 1;
      else j++;
    }
    return j + 1;
  }
  if (c === "/" && (prev === "" || "(,=:[!&|?{};+-*%<>~^".includes(prev))) {
    let j = i + 1;
    let cls = false;
    while (j < s.length && (cls || s[j] !== "/")) {
      if (s[j] === "\\") j++;
      else if (s[j] === "[") cls = true;
      else if (s[j] === "]") cls = false;
      j++;
    }
    j++;
    while (isId(s[j])) j++;
    return j;
  }
  return -1;
}

/** Index of the bracket closing the one at `open`. */
function matchClose(s: string, open: number): number {
  let depth = 0;
  let prev = "";
  for (let i = open; i < s.length; ) {
    const skip = skipLiteral(s, i, prev);
    if (skip >= 0) {
      i = skip;
      prev = "a";
      continue;
    }
    const c = s[i] as string;
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c) && --depth === 0) return i;
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  throw new Error("his-source: unbalanced brackets");
}

/** End (exclusive) of a declarator's initializer starting at `i`: the `,` or `;` at depth 0. */
function initializerEnd(s: string, i: number): number {
  let prev = "=";
  while (i < s.length) {
    const skip = skipLiteral(s, i, prev);
    if (skip >= 0) {
      i = skip;
      prev = "a";
      continue;
    }
    const c = s[i] as string;
    if ("([{".includes(c)) {
      i = matchClose(s, i) + 1;
      prev = ")";
      continue;
    }
    if (c === "," || c === ";") return i;
    if (c === "\n") {
      // A statement without a semicolon: the next line starts at column 0 and nothing dangles.
      const next = s[i + 1];
      if (next && !/\s/.test(next) && !"(,=+-*/?:[{&|.".includes(prev) && !".?:".includes(next)) return i;
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return i;
}

const declCache = new WeakMap<object, Map<string, Decl>>();
const textKeys = new Map<string, object>();

/** Every top-level `function` and simple `const`/`let`/`var` declarator of a classic script. */
export function topLevel(src: string): Map<string, Decl> {
  let key = textKeys.get(src);
  if (!key) {
    key = {};
    textKeys.set(src, key);
  }
  const hit = declCache.get(key);
  if (hit) return hit;
  const out = new Map<string, Decl>();
  let i = 0;
  let prev = "";
  while (i < src.length) {
    const atLineStart = i === 0 || src[i - 1] === "\n";
    if (atLineStart) {
      const fn = /^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/.exec(src.slice(i, i + 200));
      if (fn) {
        const paren = i + fn[0].length - 1;
        const body = src.indexOf("{", matchClose(src, paren));
        const end = matchClose(src, body) + 1;
        out.set(fn[1] as string, {
          name: fn[1] as string,
          text: src.slice(i, end),
          keyword: "function",
          start: i,
          end,
        });
        i = end;
        prev = "}";
        continue;
      }
      const kw = /^(const|let|var)\s+/.exec(src.slice(i, i + 12));
      if (kw) {
        let j = i + kw[0].length;
        for (;;) {
          while (/\s/.test(src[j] ?? "")) j++;
          ID.lastIndex = j;
          const m = ID.exec(src);
          let end: number;
          if (m) {
            let k = j + m[0].length;
            while (src[k] === " ") k++;
            end = src[k] === "=" ? initializerEnd(src, k + 1) : k;
            out.set(m[0], {
              name: m[0],
              text: src.slice(j, end).trimEnd(),
              keyword: kw[1] as Decl["keyword"],
              start: j,
              end,
            });
          } else end = initializerEnd(src, j); // destructuring: skipped
          j = end;
          if (src[j] === ",") {
            j++;
            continue;
          }
          break;
        }
        i = j + 1;
        prev = ";";
        continue;
      }
    }
    const skip = skipLiteral(src, i, prev);
    if (skip >= 0) {
      i = skip;
      prev = "a";
      continue;
    }
    const c = src[i] as string;
    if ("([{".includes(c)) {
      i = matchClose(src, i) + 1;
      prev = ")";
      continue;
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  declCache.set(key, out);
  return out;
}

/** Identifiers his text uses (not after a `.`), strings and comments skipped. */
function identifiers(text: string): Set<string> {
  const out = new Set<string>();
  let prev = "";
  for (let i = 0; i < text.length; ) {
    const skip = skipLiteral(text, i, prev);
    if (skip >= 0) {
      // Template literals: their ${…} expressions can name declarations too.
      if (text[i] === "`")
        for (const m of text.slice(i, skip).matchAll(/\$\{([^}]*)\}/g))
          for (const n of identifiers(m[1] as string)) out.add(n);
      i = skip;
      prev = "a";
      continue;
    }
    ID.lastIndex = i;
    const m = isId(text[i - 1]) ? null : ID.exec(text);
    if (m && m.index === i) {
      if (prev !== "." || text[i - 2] === ".") out.add(m[0]);
      i += m[0].length;
      prev = "a";
      continue;
    }
    if (!/\s/.test(text[i] as string)) prev = text[i] as string;
    i++;
  }
  return out;
}

/** His text of one top-level declaration, byte for byte. */
export function hisText(src: string, name: string): string {
  const d = topLevel(src).get(name);
  if (!d) throw new Error(`his-source: no top-level ${name}`);
  return d.text;
}

/** The declarations `name` needs, itself included, in file order; `bound` names are left out. */
export function hisClosure(src: string, name: string, bound: string[] = []): Decl[] {
  const all = topLevel(src);
  const seen = new Map<string, Decl>();
  const visit = (n: string) => {
    const d = all.get(n);
    if (!d || seen.has(n) || bound.includes(n)) return;
    seen.set(n, d);
    for (const id of identifiers(d.text)) visit(id);
  };
  visit(name);
  if (!seen.has(name)) throw new Error(`his-source: no top-level ${name}`);
  return [...seen.values()].sort((a, b) => a.start - b.start);
}

/**
 * A program evaluating to his `name`, built only from his own declarations. With `bound` names
 * (his top-level state such as `field`, or the DOM reader `element`), it evaluates to a maker
 * `(values) => name` whose closure takes those names from `values` instead of his declarations.
 */
export function hisProgram(src: string, name: string, bound: string[] = []): string {
  const all = topLevel(src);
  const body = hisClosure(src, name, bound)
    .map((d) => (d.keyword === "function" ? d.text : `${d.keyword} ${d.text};`))
    .join("\n");
  if (!bound.length) return `(() => {\n"use strict";\n${body}\nreturn ${name};\n})()`;
  const binds = bound
    .map((b) => `${all.get(b)?.keyword === "let" ? "let" : "const"} ${b} = __his[${JSON.stringify(b)}];`)
    .join("\n");
  return `((__his) => {\n"use strict";\n${binds}\n${body}\nreturn ${name};\n})`;
}

/** "name" or "name|bound1|bound2" (the part after "his:" in a getter name). */
export function hisSpec(spec: string): [string, string[]] {
  const [name = "", ...bound] = spec.split("|");
  return [name, bound];
}
