// One catalog of Austin's formulas, the functions of his model the app calls, and how each live plot
// is computed (its method), cross-linked. Pure: the registry data and the text of his files go in,
// the catalog comes out. Nothing here is typed from memory: functions are found by parsing each
// plot's `calls` string and then locating the definition in the real file text. His comments are
// quoted verbatim; every sentence written by us sits in a field named `note`.
import type { Formula, SourceRef } from "@/symbols/contract";
import type { PlotDef } from "./plot-def";
import type { Topic } from "./topics";
import type { Visual } from "./visuals/types";

// ---------------------------------------------------------------------------------------------
// Reading his files: comments and strings are blanked (same length, newlines kept) so brackets
// and names can be matched on code only, and every comment is kept with its position.

interface Comment {
  start: number;
  end: number;
  /** Nothing but whitespace before it on its first line. */
  ownLine: boolean;
}

const JS_FILE = /\.(c|m)?js$/;
const HTML_FILE = /\.html?$/;
const IDENT = "[A-Za-z_$][\\w$]*";
const REGEX_AFTER = new Set("(,=:[!&|?{};+-*%<>~^".split(""));
const REGEX_AFTER_WORD = /(?:^|[^\w$.])(?:return|typeof|case|in|of|do|else|void)$/;

function maskJs(text: string, from: number, to: number, out: string[], comments: Comment[]) {
  const blank = (a: number, b: number) => {
    for (let k = a; k < b; k++) if (text[k] !== "\n") out[k] = " ";
  };
  const lineStartsBlank = (p: number) => {
    for (let k = p - 1; k >= from && text[k] !== "\n"; k--)
      if (text[k] !== " " && text[k] !== "\t") return false;
    return true;
  };
  /** Blanks a template literal from its opening backtick; `${…}` parts stay code. Returns the end. */
  const template = (start: number): number => {
    let i = start + 1;
    let run = i;
    while (i < to && text[i] !== "`") {
      if (text[i] === "\\") i += 2;
      else if (text[i] === "$" && text[i + 1] === "{") {
        blank(run, i);
        i = code(i + 2, true) + 1;
        run = i;
      } else i++;
    }
    blank(run, Math.min(i, to));
    return Math.min(i + 1, to);
  };
  /** Masks code from `i`; inside `${…}` it stops at (and returns the index of) the closing brace. */
  const code = (start: number, inTemplate: boolean): number => {
    let i = start;
    let depth = 0;
    let lastCode = "";
    while (i < to) {
      const c = text[i]!;
      const n = text[i + 1];
      if (c === "/" && n === "/") {
        let e = text.indexOf("\n", i);
        if (e < 0 || e > to) e = to;
        comments.push({ start: i, end: e, ownLine: lineStartsBlank(i) });
        blank(i, e);
        i = e;
      } else if (c === "/" && n === "*") {
        let e = text.indexOf("*/", i + 2);
        e = e < 0 || e + 2 > to ? to : e + 2;
        comments.push({ start: i, end: e, ownLine: lineStartsBlank(i) });
        blank(i, e);
        i = e;
      } else if (c === "'" || c === '"') {
        let e = i + 1;
        while (e < to && text[e] !== c && text[e] !== "\n") e += text[e] === "\\" ? 2 : 1;
        blank(i + 1, Math.min(e, to));
        i = Math.min(e + 1, to);
        lastCode = c;
      } else if (c === "`") {
        i = template(i);
        lastCode = c;
      } else if (
        c === "/" &&
        (lastCode === "" ||
          REGEX_AFTER.has(lastCode) ||
          REGEX_AFTER_WORD.test(text.slice(Math.max(from, i - 12), i).trimEnd()))
      ) {
        let e = i + 1;
        let cls = false;
        while (e < to && text[e] !== "\n" && (text[e] !== "/" || cls)) {
          if (text[e] === "\\") e++;
          else if (text[e] === "[") cls = true;
          else if (text[e] === "]") cls = false;
          e++;
        }
        blank(i + 1, Math.min(e, to));
        i = Math.min(e + 1, to);
        lastCode = ")";
      } else {
        if (c === "{") depth++;
        else if (c === "}") {
          if (inTemplate && depth === 0) return i;
          depth--;
        }
        if (c !== " " && c !== "\t" && c !== "\n" && c !== "\r") lastCode = c;
        i++;
      }
    }
    return to;
  };
  code(from, false);
}

const OPEN = "([{";
const CLOSE = ")]}";

/** Index of the bracket closing the one at `i`, or -1. */
function matchClose(m: string, i: number): number {
  let d = 0;
  for (let k = i; k < m.length; k++) {
    const c = m[k]!;
    if (OPEN.includes(c)) d++;
    else if (CLOSE.includes(c) && --d === 0) return k;
  }
  return -1;
}

const skipWs = (m: string, i: number) => {
  while (i < m.length && /\s/.test(m[i]!)) i++;
  return i;
};
const prevCode = (m: string, i: number) => {
  let k = i - 1;
  while (k >= 0 && /\s/.test(m[k]!)) k--;
  return k;
};

/** End (exclusive) of an arrow function's expression body starting at `p`. */
function expressionEnd(m: string, p: number): number {
  let d = 0;
  for (let k = p; k < m.length; k++) {
    const c = m[k]!;
    if (OPEN.includes(c)) d++;
    else if (CLOSE.includes(c)) {
      if (d === 0) return k;
      d--;
    } else if (d === 0 && (c === ";" || c === ",")) return k;
    else if (d === 0 && c === "\n") {
      const before = m[prevCode(m, k)] ?? "";
      const after = m[skipWs(m, k)] ?? "";
      if (!"=+-*/%&|?:<>".includes(before) && !".?:+-*/%&|<>=".includes(after)) return k;
    }
  }
  return m.length;
}

export interface LabDef {
  name: string;
  file: string;
  /** Character range of the whole definition, and of its body. */
  start: number;
  end: number;
  bodyStart: number;
  lines: [number, number];
  /** Declared at the top level of the file (inside no bracket). */
  top: boolean;
  /** The definition's head exactly as he wrote it (through the parameter list / the arrow). */
  signature: string;
  /** His comment directly above the definition and/or beside its first line, verbatim; null if he wrote none. */
  comment: string | null;
  /**
   * What his code returns, verbatim: the arrow's expression, or the last `return …` written directly
   * in the body. Left out when there is none or it runs past RETURN_LIMIT characters.
   */
  returns?: string;
}

const RETURN_LIMIT = 600;

interface GlobalDecl {
  name: string;
  file: string;
  /** Body of the IIFE or object literal that builds it. */
  scope?: [number, number];
  /** `const x = createX()`: the function that builds it. */
  factory?: string;
  /** `window.x = name`: the definition it publishes, and where the assignment is. */
  alias?: { name: string; at: number };
}

export interface ParsedFile {
  file: string;
  text: string;
  masked: string;
  defs: LabDef[];
  globals: GlobalDecl[];
  /** <script src> of an HTML page, resolved from the repo root. */
  scripts: string[];
  lineOf: (pos: number) => number;
}

const KEYWORDS = new Set(
  "if for while switch catch function return with do else typeof new await super constructor".split(" "),
);

/** Parses one of his .js files, or the inline scripts of one of his .html pages. */
export function parseFile(file: string, text: string): ParsedFile {
  const out = text.split("");
  const comments: Comment[] = [];
  const scripts: string[] = [];
  if (HTML_FILE.test(file)) {
    for (let k = 0; k < out.length; k++) if (out[k] !== "\n") out[k] = " ";
    const tag = /<script\b([^>]*)>/gi;
    for (let t = tag.exec(text); t; t = tag.exec(text)) {
      const attrs = t[1] ?? "";
      const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1];
      const type = /\btype\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1];
      const from = t.index + t[0].length;
      let to = text.toLowerCase().indexOf("</script", from);
      if (to < 0) to = text.length;
      if (src) {
        if (!/^(https?:)?\/\//.test(src)) scripts.push(joinPath(file, src.split(/[?#]/)[0] ?? ""));
      } else if (!type || /javascript|module/.test(type)) {
        for (let k = from; k < to; k++) out[k] = text[k]!;
        maskJs(text, from, to, out, comments);
      }
      tag.lastIndex = to;
    }
  } else maskJs(text, 0, text.length, out, comments);
  const masked = out.join("");

  const lineStarts = [0];
  for (let k = 0; k < text.length; k++) if (text[k] === "\n") lineStarts.push(k + 1);
  const lineOf = (pos: number) => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid]! <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };

  /** His comment above line `line` (an unbroken run of comment-only lines) and beside the head. */
  const commentFor = (start: number, headEnd: number): string | null => {
    const first = lineOf(start);
    const above: Comment[] = [];
    let want = first - 1;
    for (let k = comments.length - 1; k >= 0; k--) {
      const c = comments[k]!;
      if (c.start >= start) continue;
      if (!c.ownLine || lineOf(c.end) !== want) break;
      if (masked.slice(c.end, lineStarts[want] ?? text.length).trim() !== "") break;
      above.unshift(c);
      want = lineOf(c.start) - 1;
    }
    const lastHeadLine = lineOf(headEnd);
    const beside = comments.filter(
      (c) => !c.ownLine && c.start > start && lineOf(c.start) >= first && lineOf(c.start) <= lastHeadLine,
    );
    // A one-line definition: the comment at the end of that line is beside it too.
    const lines = [
      ...(above.length
        ? [text.slice(lineStarts[lineOf(above[0]!.start) - 1], above[above.length - 1]!.end)]
        : []),
      ...beside.map((c) => text.slice(c.start, c.end)),
    ];
    if (!lines.length) return null;
    return lines
      .join("\n")
      .split("\n")
      .map((l) => l.trim())
      .join("\n");
  };

  const returned = (bodyStart: number, end: number): { returns?: string } => {
    let from = -1;
    let to = end;
    if (masked[bodyStart] !== "{") from = bodyStart;
    else {
      let d = 0;
      for (let k = bodyStart; k < end; k++) {
        const c = masked[k]!;
        if (OPEN.includes(c)) d++;
        else if (CLOSE.includes(c)) d--;
        else if (
          d === 1 &&
          c === "r" &&
          /^return\b/.test(masked.slice(k, k + 7)) &&
          !/[\w$.]/.test(masked[k - 1] ?? "")
        ) {
          from = k;
          to = expressionEnd(masked, k + 6);
          // `return` then a line break and an object: keep the whole statement.
          if (masked.slice(k + 6, to).trim() === "") to = end - 1;
        }
      }
    }
    const code = from < 0 ? "" : text.slice(from, to).trim();
    return code && code !== "return" && code.length <= RETURN_LIMIT ? { returns: code } : {};
  };
  const defs: LabDef[] = [];
  const seen = new Set<number>();
  const add = (name: string, start: number, headEnd: number, bodyStart: number, end: number) => {
    if (seen.has(bodyStart) || end <= bodyStart) return;
    seen.add(bodyStart);
    // The comment beside a one-line definition sits after its end, on the same line.
    const besideEnd =
      lineOf(end) === lineOf(start) ? (lineStarts[lineOf(start)] ?? text.length) - 1 : headEnd;
    defs.push({
      name,
      file,
      start,
      end,
      bodyStart,
      lines: [lineOf(start), lineOf(Math.max(start, end - 1))],
      top: false,
      signature: text.slice(start, headEnd).trim(),
      comment: commentFor(start, Math.max(headEnd, besideEnd)),
      ...returned(bodyStart, end),
    });
  };
  /** From the `(` of a parameter list: a `{` body, or `=>` and its body. */
  const body = (
    paren: number,
    arrow: boolean,
  ): { headEnd: number; bodyStart: number; end: number } | null => {
    const close = matchClose(masked, paren);
    if (close < 0) return null;
    let p = skipWs(masked, close + 1);
    if (arrow) {
      if (masked.slice(p, p + 2) !== "=>") return null;
      return arrowBody(p + 2);
    }
    if (masked[p] !== "{") return null;
    const e = matchClose(masked, p);
    p = close + 1;
    return e < 0 ? null : { headEnd: p, bodyStart: skipWs(masked, p), end: e + 1 };
  };
  const arrowBody = (afterArrow: number) => {
    const p = skipWs(masked, afterArrow);
    if (masked[p] === "{") {
      const e = matchClose(masked, p);
      return e < 0 ? null : { headEnd: afterArrow, bodyStart: p, end: e + 1 };
    }
    return { headEnd: afterArrow, bodyStart: p, end: expressionEnd(masked, p) };
  };

  // function name(…) {…}
  const fn = new RegExp(`\\b(?:async\\s+)?function\\s*\\*?\\s*(${IDENT})\\s*\\(`, "g");
  for (let m = fn.exec(masked); m; m = fn.exec(masked)) {
    const b = body(m.index + m[0].length - 1, false);
    if (b) add(m[1]!, m.index, b.headEnd, b.bodyStart, b.end);
  }
  // name = (…) => …   name = x => …   name = function(…) {…}   and the same after `name:` in an object
  const assign = new RegExp(
    `(${IDENT})\\s*(=(?![=>])|:)\\s*(?:async\\s+)?(?:(function\\b\\s*\\*?\\s*(?:${IDENT}\\s*)?\\()|(\\()|(${IDENT})\\s*=>)`,
    "g",
  );
  for (let m = assign.exec(masked); m; m = assign.exec(masked)) {
    assign.lastIndex = m.index + m[1]!.length;
    const name = m[1]!;
    const before = prevCode(masked, m.index);
    if (/[\w$]/.test(masked[m.index - 1] ?? "")) continue;
    if (m[2] === ":" && !"{,".includes(masked[before] ?? "{")) continue;
    if (m[2] !== ":" && "=!<>+-*/%&|^".includes(masked[before] ?? " ") && masked[before] !== undefined) {
      // `a == b => …` cannot occur; `x = y = z => …` is fine. Only a comparison operator is skipped.
      if ("!<>".includes(masked[before]!)) continue;
    }
    let start = m.index;
    const decl = /(?:const|let|var)\s+$/.exec(masked.slice(Math.max(0, start - 12), start));
    if (decl) start -= decl[0].length;
    const open = m.index + m[0].length - 1;
    const b = m[3] ? body(open, false) : m[4] ? body(open, true) : arrowBody(m.index + m[0].length);
    if (b) add(name, start, b.headEnd, b.bodyStart, b.end);
  }
  // name(…) {…} as a method of an object literal
  const method = new RegExp(`(?:async\\s+)?(${IDENT})\\s*\\(`, "g");
  for (let m = method.exec(masked); m; m = method.exec(masked)) {
    if (KEYWORDS.has(m[1]!) || /[\w$.]/.test(masked[m.index - 1] ?? "")) continue;
    if (!"{,".includes(masked[prevCode(masked, m.index)] ?? " ")) continue;
    const b = body(m.index + m[0].length - 1, false);
    if (b) add(m[1]!, m.index, b.headEnd, b.bodyStart, b.end);
  }
  defs.sort((a, b) => a.start - b.start);

  // Top-level declarations: what each global is built by.
  const depth = new Int32Array(masked.length + 1);
  for (let k = 0, d = 0; k < masked.length; k++) {
    const c = masked[k]!;
    if (CLOSE.includes(c)) d--;
    depth[k] = d;
    if (OPEN.includes(c)) d++;
  }
  for (const d of defs) d.top = depth[d.start] === 0;
  const globals: GlobalDecl[] = [];
  const decl = new RegExp(`\\b(?:const|let|var)\\s+(${IDENT})\\s*=\\s*`, "g");
  for (let m = decl.exec(masked); m; m = decl.exec(masked)) {
    if (depth[m.index] !== 0) continue;
    const p = m.index + m[0].length;
    const g: GlobalDecl = { name: m[1]!, file };
    const call = new RegExp(`^(?:new\\s+)?(${IDENT})\\s*\\(`).exec(masked.slice(p, p + 120));
    if (masked[p] === "(" || masked[p] === "{") {
      const e = matchClose(masked, p);
      if (e > 0) g.scope = [p + 1, e];
    } else if (call && !KEYWORDS.has(call[1]!)) g.factory = call[1]!;
    else continue;
    globals.push(g);
  }
  const published = new RegExp(
    `\\b(?:window|globalThis|self)\\.(${IDENT})\\s*=\\s*(${IDENT})\\s*[;,\\n]`,
    "g",
  );
  for (let m = published.exec(masked); m; m = published.exec(masked))
    globals.push({ name: m[1]!, file, alias: { name: m[2]!, at: m.index } });
  return { file, text, masked, defs, globals, scripts, lineOf };
}

function joinPath(from: string, rel: string): string {
  const parts = from.split("/").slice(0, -1);
  for (const s of rel.split("/")) {
    if (s === "..") parts.pop();
    else if (s && s !== ".") parts.push(s);
  }
  return parts.join("/");
}

// ---------------------------------------------------------------------------------------------
// Reading a plot's `calls` string: chains like  emittedPulse.model({…}).at([x,0,0]).sample(t)

interface Member {
  name: string;
  called: boolean;
}
interface Chain {
  root: string;
  rootCalled: boolean;
  members: Member[];
  start: number;
  end: number;
  /** `.name(…)` written after a comma or in brackets: continues an earlier chain. */
  continuation: boolean;
  /** `x = <chain>` in the calls string. */
  boundTo?: string;
  /** Written inside `owner.{a, b.c(…)}`: a member of the owner's result. */
  owner?: Chain;
}

const ID_START = /[\p{L}_$]/u;
const ID_PART = /[\p{L}\p{N}_$]/u;

export function parseCalls(written: string): Chain[] {
  // Short quoted values ('calm-all', "reflector") are blanked so they are not read as names.
  const calls = written.replace(
    /(?<![\p{L}\p{N}_$])(['"])([\w\-.:# ]{0,40})\1/gu,
    (_m, q: string, v: string) => q + " ".repeat(v.length) + q,
  );
  const chains: Chain[] = [];
  const groups: { start: number; end: number; owner: Chain }[] = [];
  const readId = (i: number) => {
    let e = i;
    while (e < calls.length && ID_PART.test(calls[e]!)) e++;
    return e;
  };
  /** Reads `(…)`, `[…]` and `.name` links from `i`; returns the members and the end. */
  const tail = (i: number, members: Member[], owner?: Chain) => {
    let called = false;
    for (;;) {
      const c = calls[i];
      if (c === "." && calls[i + 1] === "{" && owner) {
        const e = matchClose(calls, i + 1);
        if (e > 0) groups.push({ start: i + 1, end: e, owner });
        return { i, called };
      }
      if (c === "(" || c === "[") {
        const e = matchClose(calls, i);
        if (e < 0) return { i: calls.length, called };
        if (c === "(") {
          if (members.length) members[members.length - 1]!.called = true;
          else called = true;
        }
        i = e + 1;
      } else if (c === "." && ID_START.test(calls[i + 1] ?? "")) {
        const e = readId(i + 1);
        members.push({ name: calls.slice(i + 1, e), called: false });
        i = e;
      } else return { i, called };
    }
  };
  for (let i = 0; i < calls.length; ) {
    const c = calls[i]!;
    const prev = calls[i - 1] ?? "";
    if (ID_START.test(c) && !ID_PART.test(prev)) {
      const e = readId(i);
      if (prev === "." && calls.slice(i - 3, i) !== "...") {
        // `.name` not attached to anything on its left: continues an earlier chain.
        const before = calls[prevCode(calls, i - 1)] ?? "";
        if (i - 1 === 0 || ",(;{ ".includes(calls[i - 2] ?? " ") || ",(;".includes(before)) {
          const members: Member[] = [{ name: calls.slice(i, e), called: false }];
          const t = tail(e, members);
          chains.push({ root: "", rootCalled: false, members, start: i - 1, end: t.i, continuation: true });
        }
        i = e;
        continue;
      }
      const members: Member[] = [];
      const chain: Chain = {
        root: calls.slice(i, e),
        rootCalled: false,
        members,
        start: i,
        end: e,
        continuation: false,
      };
      const t = tail(e, members, chain);
      chain.rootCalled = t.called;
      chain.end = t.i;
      const group = groups.filter((g) => g.start < i && i < g.end && g.owner !== chain).pop();
      if (group && "{,".includes(calls[prevCode(calls, i)] ?? "")) {
        members.unshift({ name: chain.root, called: chain.rootCalled });
        chain.root = "";
        chain.rootCalled = false;
        chain.continuation = true;
        chain.owner = group.owner;
      }
      const bound = new RegExp(`(${IDENT})\\s*=\\s*$`).exec(calls.slice(0, i));
      if (bound && !/[=!<>]$/.test(calls.slice(0, bound.index))) chain.boundTo = bound[1]!;
      chains.push(chain);
      i = e;
    } else i++;
  }
  return chains;
}

// ---------------------------------------------------------------------------------------------
// The catalog

export interface CatalogFunction {
  /** "<file>:<first line>": stable while his file does not move the definition. */
  id: string;
  /** What it is reached through, as the plots write it: "fieldLab", "emittedPulse.model().at()". */
  object: string;
  method: string;
  /** object + "." + method */
  name: string;
  /** Other spellings of the same definition in plots' `calls` (local variables, short forms). */
  aliases: string[];
  file: string;
  lines: [number, number];
  /** Exactly as he wrote it. */
  signature: string;
  /** His comment directly above or beside the definition, verbatim. null: he wrote none there. */
  comment: string | null;
  /** What his code returns, verbatim (see LabDef.returns). Absent: not stated in one short statement. */
  returns?: string;
  /** Ours, not his: how the definition was found when that was not a plain lookup. */
  note?: string;
  /** Formula ids whose cited lines of the same file overlap this definition. */
  formulas: string[];
  /** plotDef ids whose `calls` name it. */
  plots: string[];
}

export interface Unresolved {
  plot: string;
  /** The call as written in `calls`. */
  call: string;
  /** "object.method" (or the bare name) for matching against the test's list. */
  key: string;
  note: string;
}

export interface CatalogFormula {
  formula: Formula;
  /** Topics that list it (directly, or through one of their plots). */
  topics: string[];
  /** plotDef ids whose `formulas` name it. */
  plots: string[];
  /** Catalog function ids whose lines overlap its source. */
  functions: string[];
}

export interface MethodStep {
  kind: "load" | "call" | "source" | "inputs" | "draw" | "remark";
  /** Ours: composed from the plot definition's fields. */
  note: string;
  /** Field values shown as they are (his function names, file paths). */
  items?: string[];
  source?: SourceRef;
}

export interface CatalogMethod {
  plot: string;
  title: string;
  topics: string[];
  source: SourceRef;
  /** The plot definition's `calls`, as written. */
  calls: string;
  /** The plot definition's `note` (written for the app, not by Austin). */
  note?: string;
  steps: MethodStep[];
  formulas: string[];
  /** Catalog function ids, in the order `calls` names them. */
  functions: string[];
  /** Visual ids (his GIFs, toolkit demos, page sims, archive viewers) this plot redraws. */
  demos: string[];
}

export interface Catalog {
  formulas: CatalogFormula[];
  functions: CatalogFunction[];
  methods: CatalogMethod[];
  unresolved: Unresolved[];
  /** Files the plots name that were not supplied (nothing could be located in them). */
  missingFiles: string[];
  counts: { formulas: number; functions: number; methods: number; crossLinks: number; unresolved: number };
}

export interface CatalogInput {
  plotDefs: PlotDef[];
  formulas: Formula[];
  topics: Topic[];
  visuals: Visual[];
  /** His lab scripts, in load order (LAB_SCRIPTS). */
  labScripts: readonly string[];
  /** Text of his files by repo path. Missing ones are reported, not guessed. */
  files: Record<string, string>;
  /** His toolkit page; its scripts that are not lab scripts are searched last. Default "time_machine.html". */
  toolkitPage?: string;
}

/** His code files the catalog reads for these plots (first round; see `pageScripts`). */
export function catalogFiles(
  plotDefs: PlotDef[],
  labScripts: readonly string[],
  toolkitPage = "time_machine.html",
): string[] {
  const out = new Set<string>([...labScripts, toolkitPage]);
  for (const d of plotDefs) {
    for (const f of [d.source.file, ...(d.extraScripts ?? []), ...(d.pages ?? [])])
      if (JS_FILE.test(f) || HTML_FILE.test(f)) out.add(f);
  }
  return [...out];
}

/** Local scripts one of his pages loads with <script src> (second round of files to read). */
export const pageScripts = (file: string, text: string): string[] =>
  HTML_FILE.test(file) ? parseFile(file, text).scripts.filter((s) => JS_FILE.test(s)) : [];

/** Array and string methods: `frames.map(…)` in a `calls` string is JavaScript's, not his. */
const BUILTIN = new Set(
  "map filter reduce forEach find findIndex some every slice concat join flat flatMap includes indexOf push sort reverse keys values entries trim split toFixed fill at then replace".split(
    " ",
  ),
);

/** Bare names in a `calls` string that are JavaScript's own. */
const MATH = new Set(
  "cos sin tan sqrt abs min max round floor ceil hypot exp log log10 log2 pow atan2 sign".split(" "),
);
const JS_GLOBAL = new Set("Math Number Array Object JSON String Float32Array Float64Array".split(" "));

type Scope = { file: ParsedFile; range: [number, number]; def?: LabDef; note?: string };

export function buildCatalog(input: CatalogInput): Catalog {
  const { plotDefs, formulas, topics, visuals, labScripts } = input;
  const parsed = new Map<string, ParsedFile>();
  const parse = (file: string): ParsedFile | undefined => {
    if (
      !parsed.has(file) &&
      typeof input.files[file] === "string" &&
      (JS_FILE.test(file) || HTML_FILE.test(file))
    )
      parsed.set(file, parseFile(file, input.files[file]!));
    return parsed.get(file);
  };
  const missing = new Set<string>();

  const inside = (d: LabDef, r: [number, number]) => d.start >= r[0] && d.end <= r[1];
  /** Definitions named `name` in a scope, outermost first. */
  const defsIn = (s: Scope, name: string): LabDef[] => {
    const all = s.file.defs.filter((d) => d !== s.def && inside(d, s.range));
    const nest = (d: LabDef) => all.filter((o) => o !== d && o.bodyStart <= d.start && d.end <= o.end).length;
    return all
      .filter((d) => d.name === name)
      .map((d) => ({ d, n: nest(d) }))
      .sort((a, b) => a.n - b.n || a.d.start - b.d.start)
      .map((x) => x.d);
  };
  /** `name: other` / `name = other` in a returned or built object: the definition it points at. */
  const aliasIn = (s: Scope, name: string): { d: LabDef; note: string } | undefined => {
    const n = name.replace(/\$/g, "\\$");
    const text = s.file.masked.slice(s.range[0], s.range[1]);
    const renamed = new RegExp(`[{,]\\s*${n}\\s*:\\s*(${IDENT})\\s*[,}]`, "g");
    for (let m = renamed.exec(text); m; m = renamed.exec(text)) {
      const d = defsIn(s, m[1]!)[0];
      if (d)
        return { d, note: `His object lists it as "${name}: ${m[1]}"; this is the definition of ${m[1]}.` };
    }
    const made = new RegExp(`(?<![\\w$.])${n}\\s*=\\s*(${IDENT})\\s*\\(`, "g");
    for (let m = made.exec(text); m; m = made.exec(text)) {
      const d = defsIn(s, m[1]!)[0];
      if (d)
        return { d, note: `His code builds "${name}" with ${m[1]}(…); this is the definition of ${m[1]}.` };
    }
    return undefined;
  };
  /** The object's `return {…}` (or literal) lists `name`. */
  const exported = (s: Scope, name: string) =>
    new RegExp(`[{,]\\s*${name.replace(/\$/g, "\\$")}\\s*[,}:(]`).test(
      s.file.masked.slice(s.range[0], s.range[1]),
    );
  const scopeOf = (file: ParsedFile, d: LabDef): Scope => ({ file, range: [d.bodyStart, d.end], def: d });

  /** A global or a top-level function, searched in this plot's files (lab scripts first). */
  const rootScope = (name: string, files: ParsedFile[], seen = new Set<string>()): Scope | undefined => {
    if (seen.has(name)) return undefined;
    seen.add(name);
    for (const f of files) {
      const g = f.globals.find((x) => x.name === name);
      if (g?.scope) return { file: f, range: g.scope };
      if (g?.factory) {
        const made = rootScope(g.factory, files, seen);
        if (made) return made;
      }
      if (g?.alias) {
        // The definition of that name whose surrounding function also holds the assignment.
        const at = g.alias.at;
        const cands = f.defs.filter((d) => d.name === g.alias?.name);
        const parent = (d: LabDef) =>
          f.defs.filter((o) => o !== d && o.bodyStart <= d.start && d.end <= o.end).pop();
        const d =
          cands.find((c) => {
            const p = parent(c);
            return p ? p.bodyStart <= at && at <= p.end : true;
          }) ?? cands[0];
        if (d)
          return {
            ...scopeOf(f, d),
            note: `His page publishes it as window.${name} = ${g.alias.name}; this is the definition of ${g.alias.name}.`,
          };
      }
      const top = topLevel(f, name);
      if (top) return scopeOf(f, top);
    }
    return undefined;
  };
  const topLevel = (f: ParsedFile, name: string) => f.defs.find((d) => d.name === name && d.top);

  const fns = new Map<string, CatalogFunction>();
  const plotFns = new Map<string, string[]>();
  const unresolved: Unresolved[] = [];

  const record = (plot: string, d: LabDef, object: string, called: string, note?: string) => {
    const id = `${d.file}:${d.lines[0]}`;
    const name = object ? `${object}.${called}` : called;
    let f = fns.get(id);
    if (!f) {
      f = {
        id,
        object,
        method: called,
        name,
        aliases: [],
        file: d.file,
        lines: d.lines,
        signature: d.signature,
        comment: d.comment,
        ...(d.returns ? { returns: d.returns } : {}),
        ...(note ? { note } : {}),
        formulas: [],
        plots: [],
      };
      fns.set(id, f);
    } else if (f.name !== name) {
      // A plainly written name beats one that had to be matched.
      const other = f.note && !note ? f.name : name;
      if (f.note && !note) {
        f.object = object;
        f.method = called;
        f.name = name;
        delete f.note;
      }
      if (other !== f.name && other !== f.method && !f.aliases.includes(other)) f.aliases.push(other);
      f.aliases = f.aliases.filter((a) => a !== f?.name);
    }
    if (!f.plots.includes(plot)) f.plots.push(plot);
    const list = plotFns.get(plot) ?? [];
    if (!list.includes(id)) list.push(id);
    plotFns.set(plot, list);
  };

  const filesOf = (names: string[]): ParsedFile[] => {
    const files: ParsedFile[] = [];
    for (const name of names) {
      const f = parse(name);
      if (!f) {
        missing.add(name);
        continue;
      }
      files.push(f);
      for (const s of f.scripts) {
        if (!JS_FILE.test(s)) continue;
        const sub = parse(s);
        if (sub) files.push(sub);
        else missing.add(s);
      }
    }
    return [...new Set(files)];
  };
  // Scripts of his toolkit page that the app does not run (they drive that page's DOM).
  const toolkitPage = input.toolkitPage ?? "time_machine.html";
  const notLoaded = filesOf([toolkitPage]).filter(
    (f) => f.file !== toolkitPage && !labScripts.includes(f.file),
  );
  const notLoadedNote = (file: string) =>
    `Defined in ${file}, which the app does not run (it is not a lab script, nor a script or page a plot loads). The plot's calls name it; the app cannot call it directly.`;
  /** What a nested definition belongs to: the global or top-level function around it. */
  const ownerLabel = (f: ParsedFile, d: LabDef): string => {
    const g = f.globals.find((x) => x.scope && inside(d, x.scope));
    if (g) return g.name;
    const top = f.defs.find((o) => o !== d && o.bodyStart <= d.start && d.end <= o.end);
    return top ? `${top.name}()` : "";
  };

  for (const def of plotDefs) {
    const files = filesOf([...new Set([...labScripts, ...(def.extraScripts ?? []), ...(def.pages ?? [])])]);
    // Read but not run: the file the plot cites, then the rest of his toolkit page's scripts.
    const cited =
      JS_FILE.test(def.source.file) || HTML_FILE.test(def.source.file) ? filesOf([def.source.file]) : [];
    const unrun = [...new Set([...cited, ...notLoaded])].filter((f) => !files.includes(f));

    const chains = parseCalls(def.calls);
    /** Scopes each resolved chain passed through (root first), for continuations and bindings. */
    type Trail = { scopes: Scope[]; labels: string[]; ok: boolean };
    const trail = new Map<Chain, Trail>();
    const bindings = new Map<string, Chain>();
    for (const c of chains) if (c.boundTo && !bindings.has(c.boundTo)) bindings.set(c.boundTo, c);
    const fail = (c: Chain, key: string, note: string) => {
      if (!unresolved.some((u) => u.plot === def.id && u.key === key))
        unresolved.push({ plot: def.id, call: def.calls.slice(c.start, c.end), key, note });
    };

    /** Walks `.a(…).b(…)` from a scope; returns the scopes passed through. */
    const walk = (
      c: Chain,
      members: Member[],
      from: Scope,
      label: string,
      rootRange: Scope,
      commit: boolean,
      why?: string,
      allowWide = true,
    ): Trail => {
      const scopes = [from];
      const labels = [label];
      let ok = true;
      for (const m of members) {
        const here = scopes[scopes.length - 1]!;
        const at = labels[labels.length - 1]!;
        let d = defsIn(here, m.name)[0];
        let note: string | undefined;
        if (!d) {
          const a = aliasIn(here, m.name);
          d = a?.d;
          note = a?.note;
        }
        let at2 = at;
        if (!d && here !== rootRange && allowWide) {
          // The object may be built by a helper beside the function that returns it.
          const wide = defsIn(rootRange, m.name);
          if (wide.length === 1) {
            d = wide[0]!;
            const k = scopes.findLastIndex((sc) => inside(d as LabDef, sc.range));
            at2 = labels[Math.max(0, k)]!;
            note = `Not defined in the body of ${at.replace(/\(\)$/, "")}; this is the only definition of that name in ${at2.replace(/\(\)$/, "")}.`;
          }
        }
        if (!d) {
          if (m.called && !BUILTIN.has(m.name)) {
            ok = false;
            if (commit)
              fail(
                c,
                `${at.replace(/\(\)/g, "")}.${m.name}`,
                `No definition named ${m.name} found in ${here.file.file} for ${at}.`,
              );
            break;
          }
          if (m.called) break;
          // A plain property (`.frames[i]`): stay in the same scope for what follows it.
          scopes.push(here);
          labels.push(`${at}.${m.name}`);
          continue;
        }
        if (m.called && commit)
          record(def.id, d, at2, m.name, [why, note].filter(Boolean).join(" ") || undefined);
        scopes.push(scopeOf(here.file, d));
        labels.push(`${at2}.${m.name}${m.called ? "()" : ""}`);
      }
      return { scopes, labels, ok };
    };
    const found = (t: Trail) => t.ok && t.scopes.some((s, k) => k > 0 && s !== t.scopes[k - 1]);

    /** Chains already resolved, the one enclosing `c` first, then the nearest before it. */
    const others = (c: Chain) => {
      for (const o of chains)
        if (o !== c && !o.continuation && (rootScope(o.root, files) || bindings.has(o.root))) resolveChain(o);
      const rank = (o: Chain) =>
        o.start < c.start && c.start < o.end
          ? 0
          : o.start < c.start
            ? 1 + (c.start - o.start)
            : 1e6 + o.start;
      return chains.filter((o) => o !== c && trail.has(o)).sort((a, b) => rank(a) - rank(b));
    };
    /** Tries `members` against every scope other chains passed through, deepest first. */
    const fromOthers = (
      c: Chain,
      members: Member[],
      list: Chain[],
      why: (label: string) => string,
    ): boolean => {
      for (const wide of [false, true])
        for (const o of list) {
          const t = trail.get(o)!;
          for (let k = t.scopes.length - 1; k >= 0; k--) {
            if (k > 0 && t.scopes[k] === t.scopes[k - 1]) continue;
            const args = [c, members, t.scopes[k]!, t.labels[k]!, t.scopes[0]!] as const;
            if (found(walk(...args, false, undefined, wide))) {
              trail.set(c, walk(...args, true, why(t.labels[k]!), wide));
              return true;
            }
          }
        }
      return false;
    };

    const resolved = new Set<Chain>();
    const resolveChain = (c: Chain): boolean => {
      if (resolved.has(c)) return trail.has(c);
      resolved.add(c);
      const firstCall = c.members.find((m) => m.called && !BUILTIN.has(m.name));
      if (c.continuation) {
        if (c.owner) resolveChain(c.owner);
        const list = c.owner
          ? trail.has(c.owner)
            ? [c.owner]
            : []
          : chains.filter((o) => o.start < c.start && trail.has(o)).reverse();
        if (fromOthers(c, c.members, list, () => "")) return true;
        if (firstCall)
          fail(
            c,
            `.${firstCall.name}`,
            `".${firstCall.name}(" continues an earlier call, and no earlier object in this string defines it.`,
          );
        return false;
      }
      // A local name bound in the string: `cfg = fieldLab.configuration(5, 0)`.
      const bound = bindings.get(c.root);
      if (bound && bound !== c && !c.rootCalled && resolveChain(bound)) {
        const t = trail.get(bound)!;
        const last = t.scopes.length - 1;
        trail.set(c, walk(c, c.members, t.scopes[last]!, t.labels[last]!, t.scopes[0]!, true));
        return true;
      }
      const fromRoot = (root: Scope, why?: string) => {
        if (c.rootCalled && root.def) record(def.id, root.def, "", c.root, why ?? root.note);
        trail.set(c, walk(c, c.members, root, c.rootCalled ? `${c.root}()` : c.root, root, true, why));
        return true;
      };
      const loaded = rootScope(c.root, files);
      if (loaded) return fromRoot(loaded);
      if (JS_GLOBAL.has(c.root)) return false;
      if (!c.rootCalled) {
        const root = rootScope(c.root, unrun);
        if (root) return fromRoot(root, notLoadedNote(root.file.file));
      }
      if (c.rootCalled) {
        // A short form: `fieldLab.gravity(configuration(1, β), …)` for fieldLab.configuration.
        const members = [{ name: c.root, called: true }, ...c.members];
        const direct = others(c).filter((o) => {
          const t = trail.get(o)!;
          return t.scopes.some((s) => defsIn(s, c.root).some((d) => !nested(s, d)) || aliasIn(s, c.root));
        });
        if (
          fromOthers(
            c,
            members,
            direct,
            (label) =>
              `Written "${c.root}(" in a plot's calls; matched to ${label}.${c.root} because ${label} is named in the same string and defines it.`,
          )
        )
          return true;
        // Otherwise: the one function of that name that his scripts define at the top level or hand out
        // from a global / factory (never a helper nested deeper).
        const top = rootScope(c.root, unrun);
        if (top) return fromRoot(top, notLoadedNote(top.file.file));
        const all = [...files, ...unrun].flatMap((f) =>
          f.defs
            .filter((d) => d.name === c.root)
            .filter((d) => {
              const parents = f.defs.filter((o) => o !== d && o.bodyStart <= d.start && d.end <= o.end);
              const g = f.globals.find((x) => x.scope && inside(d, x.scope));
              if (g?.scope) return parents.length <= 1 && exported({ file: f, range: g.scope }, d.name);
              return (
                d.top ||
                (parents.length === 1 && parents[0]!.top && exported(scopeOf(f, parents[0]!), d.name))
              );
            })
            .map((d) => ({ f, d })),
        );
        if (all.length === 1) {
          const { f, d } = all[0]!;
          const owner = ownerLabel(f, d);
          const why =
            `Written "${c.root}(" in a plot's calls; this is the only function of that name his scripts define at the top level or hand out from an object.` +
            (unrun.includes(f) ? ` ${notLoadedNote(f.file)}` : "");
          record(def.id, d, owner, c.root, why);
          trail.set(
            c,
            walk(
              c,
              c.members,
              scopeOf(f, d),
              `${owner ? `${owner}.` : ""}${c.root}()`,
              scopeOf(f, d),
              true,
              why,
            ),
          );
          return true;
        }
        if (!MATH.has(c.root))
          fail(
            c,
            c.root,
            `"${c.root}(" is not a function of his scripts by that name (${all.length} definitions found), nor a method of an object named in this string.`,
          );
        return false;
      }
      if (!firstCall) return false;
      // `beam.steadyWave(p)`: a local name for an object another call in the string returns.
      if (
        fromOthers(
          c,
          c.members,
          others(c),
          (label) =>
            `"${c.root}" is a local name in a plot's calls; matched to ${label} because it is named in the same string and defines ${firstCall.name}.`,
        )
      )
        return true;
      fail(
        c,
        `${c.root}.${firstCall.name}`,
        `"${c.root}" is not a global of his scripts, and no object named in this string defines ${firstCall.name}.`,
      );
      return false;
    };
    const nested = (s: Scope, d: LabDef) =>
      s.file.defs.some(
        (o) => o !== d && o !== s.def && inside(o, s.range) && o.bodyStart <= d.start && d.end <= o.end,
      );

    for (const c of chains) resolveChain(c);
  }

  // Formula ↔ function: the formula's cited lines overlap the definition, same file.
  const functions = [...fns.values()].sort((a, b) => a.file.localeCompare(b.file) || a.lines[0] - b.lines[0]);
  const overlap = (a: [number, number], b: [number, number]) => a[0] <= b[1] && b[0] <= a[1];
  const formulaIds = new Set(formulas.map((f) => f.id));

  const catFormulas: CatalogFormula[] = formulas.map((formula) => {
    // The innermost catalogued definitions win: a factory that merely contains one is not listed.
    const hits = functions.filter(
      (f) => f.file === formula.source.file && formula.source.lines && overlap(f.lines, formula.source.lines),
    );
    const fnIds = hits
      .filter(
        (f) =>
          !hits.some((o) => o !== f && f.lines[0] <= o.lines[0] && o.lines[1] <= f.lines[1] && o.id !== f.id),
      )
      .map((f) => f.id);
    for (const id of fnIds) fns.get(id)!.formulas.push(formula.id);
    return {
      formula,
      topics: topics.filter((t) => t.formulas.includes(formula.id)).map((t) => t.id),
      plots: plotDefs.filter((d) => d.formulas?.includes(formula.id)).map((d) => d.id),
      functions: fnIds,
    };
  });

  const methods: CatalogMethod[] = plotDefs.map((d) => {
    const fnIds = plotFns.get(d.id) ?? [];
    const steps: MethodStep[] = [];
    const loads = [...(d.extraScripts ?? []), ...(d.pages ?? []), ...(d.data ?? [])];
    steps.push({
      kind: "load",
      note:
        `Runs his ${labScripts.length} lab scripts unmodified` +
        (d.extraScripts?.length ? `, plus ${d.extraScripts.length} more of his scripts` : "") +
        (d.pages?.length
          ? `, runs ${d.pages.length} of his pages unmodified and reads its own functions`
          : "") +
        (d.data?.length ? `, and reads ${d.data.length} of his result files as text` : "") +
        ".",
      ...(loads.length ? { items: loads } : {}),
    });
    if (d.params?.length)
      steps.push({
        kind: "inputs",
        note: "Takes these slider values (defaults shown).",
        items: d.params.map((p) => `${p.label} = ${p.value}`),
      });
    steps.push({
      kind: "call",
      note: fnIds.length
        ? `Calls his functions as written below; ${fnIds.length} of them located in his files.`
        : "Reads the values written below; no function of his was located for this plot.",
      items: [d.calls],
    });
    steps.push({ kind: "source", note: "The lines of his file the plot cites.", source: d.source });
    steps.push({
      kind: "draw",
      note:
        `Draws ${d.axes.y.label} against ${d.axes.x.label}` +
        (d.dims === 3 ? " in 3D" : "") +
        (d.animate ? ", replayed each frame with the clock" : "") +
        (d.heavy || d.slowSeconds
          ? `; computed on click${d.slowSeconds ? ` (his solve takes about ${d.slowSeconds} s)` : ""}`
          : "") +
        ".",
    });
    if (d.note) steps.push({ kind: "remark", note: d.note });
    return {
      plot: d.id,
      title: d.title,
      topics: d.topics,
      source: d.source,
      calls: d.calls,
      ...(d.note ? { note: d.note } : {}),
      steps,
      formulas: (d.formulas ?? []).filter((f) => formulaIds.has(f)),
      functions: fnIds,
      demos: visuals.filter((v) => v.plots.includes(d.id)).map((v) => v.id),
    };
  });

  const crossLinks =
    catFormulas.reduce((n, f) => n + f.plots.length + f.functions.length + f.topics.length, 0) +
    functions.reduce((n, f) => n + f.plots.length, 0) +
    methods.reduce((n, m) => n + m.demos.length + m.topics.length, 0);

  return {
    formulas: catFormulas,
    functions,
    methods,
    unresolved,
    missingFiles: [...missing],
    counts: {
      formulas: catFormulas.length,
      functions: functions.length,
      methods: methods.length,
      crossLinks,
      unresolved: unresolved.length,
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Search: every whitespace-separated token must occur (case-insensitive substring) in the entry's
// names, titles, file names, symbol ids, comments or linked ids.

export interface CatalogHits {
  formulas: CatalogFormula[];
  functions: CatalogFunction[];
  methods: CatalogMethod[];
}

export interface SearchContext {
  topics: Pick<Topic, "id" | "title">[];
  visuals: Pick<Visual, "id" | "title" | "where">[];
}

const tokens = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);
const has = (hay: string, toks: string[]) => toks.every((t) => hay.includes(t));

export function searchCatalog(
  cat: Catalog,
  q: string,
  ctx: SearchContext = { topics: [], visuals: [] },
  topic?: string,
): CatalogHits {
  const toks = tokens(q);
  const topicTitle = new Map(ctx.topics.map((t) => [t.id, t.title]));
  const demo = new Map(ctx.visuals.map((v) => [v.id, v]));
  const fn = new Map(cat.functions.map((f) => [f.id, f]));
  const method = new Map(cat.methods.map((m) => [m.plot, m]));
  const topicsOf = (ids: string[]) => ids.flatMap((t) => [t, topicTitle.get(t) ?? ""]);
  const hay = (parts: (string | undefined | null)[]) => parts.filter(Boolean).join("\n").toLowerCase();
  const fnTopics = (f: CatalogFunction) => [...new Set(f.plots.flatMap((p) => method.get(p)?.topics ?? []))];

  return {
    formulas: cat.formulas.filter(
      (f) =>
        (!topic || f.topics.includes(topic)) &&
        has(
          hay([
            f.formula.id,
            f.formula.title,
            f.formula.source.file,
            f.formula.note,
            ...f.formula.symbols,
            ...topicsOf(f.topics),
            ...f.plots,
            ...f.functions.map((id) => fn.get(id)?.name),
          ]),
          toks,
        ),
    ),
    functions: cat.functions.filter(
      (f) =>
        (!topic || fnTopics(f).includes(topic)) &&
        has(
          hay([
            f.name,
            ...f.aliases,
            f.file,
            f.signature,
            f.comment,
            f.note,
            ...f.formulas,
            ...f.plots,
            ...topicsOf(fnTopics(f)),
          ]),
          toks,
        ),
    ),
    methods: cat.methods.filter(
      (m) =>
        (!topic || m.topics.includes(topic)) &&
        has(
          hay([
            m.plot,
            m.title,
            m.calls,
            m.note,
            m.source.file,
            ...m.steps.flatMap((s) => s.items ?? []),
            ...topicsOf(m.topics),
            ...m.formulas,
            ...m.functions.map((id) => fn.get(id)?.name),
            ...m.demos.flatMap((d) => [d, demo.get(d)?.title, demo.get(d)?.where]),
          ]),
          toks,
        ),
    ),
  };
}

/** The built catalog (his files fetched from /tm/ and parsed in the browser), for other pages. */
export const getCatalog = (): Promise<Catalog> => import("./ui/catalog-data").then((m) => m.loadCatalog());
