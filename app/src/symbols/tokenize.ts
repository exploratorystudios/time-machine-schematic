import type { SymbolDef, SymbolId } from "./contract";

export type TokKind = "sym" | "op" | "kw" | "str" | "num" | "cm" | "txt";
export interface Tok {
  kind: TokKind;
  text: string;
  sym?: SymbolId;
}

const OPFN = ["min", "max", "sum", "len", "abs", "sqrt", "exp", "log", "pow", "floor", "ceil"];
const OPS = [
  "**",
  "<=",
  ">=",
  "==",
  "!=",
  "===",
  "!==",
  "+=",
  "-=",
  "*=",
  "/=",
  "+",
  "-",
  "*",
  "/",
  "<",
  ">",
  "=",
  "%",
];
const KW = [
  "const",
  "let",
  "var",
  "function",
  "return",
  "if",
  "else",
  "for",
  "while",
  "def",
  "class",
  "import",
  "from",
  "in",
  "of",
  "new",
  "and",
  "or",
  "not",
  "lambda",
  "true",
  "false",
  "True",
  "False",
  "None",
  "null",
  "this",
  "self",
];
const HASH_LANGS = new Set(["py", "python", "sh", "bash", "zsh", "yaml", "yml", "toml", "r", "rb", "ruby"]);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function symAlts(symbols: SymbolDef[]): [string, SymbolId][] {
  const alts: [string, SymbolId][] = [];
  for (const s of symbols) for (const m of s.code ?? []) if (m) alts.push([m, s.id]);
  // Longest first, so `b.sig` wins over `sig` and `mu_0` over `mu`.
  return alts.sort((a, b) => b[0].length - a[0].length);
}

function tokenRe(lang: string, alts: [string, SymbolId][]): RegExp {
  const hash = HASH_LANGS.has(lang.toLowerCase());
  const cmt = hash ? "#.*" : "\\/\\/.*|\\/\\*[\\s\\S]*?\\*\\/";
  const ops = [...OPS].sort((a, b) => b.length - a.length);
  // Python's // is floor division, an operator; JS gets it as a comment above.
  if (hash) ops.unshift("//");
  const sym = alts.length ? alts.map(([m]) => `(?<![\\w.])${esc(m)}(?![\\w])`).join("|") : "(?!)";
  return new RegExp(
    `(${cmt})|("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*'|\`[^\`]*\`)|(${sym})|(\\b(?:${OPFN.join("|")})(?=\\s*\\())|(\\b(?:${KW.join("|")})\\b)|(${ops.map(esc).join("|")})|(\\b\\d+(?:\\.\\d+)?(?:e[-+]?\\d+)?\\b)`,
    "g",
  );
}

/** Splits code into colored tokens: symbol spellings (longest first), gray operators, comments, strings. */
export function tokenize(code: string, symbols: SymbolDef[], lang = "js"): Tok[] {
  const alts = symAlts(symbols);
  const re = tokenRe(lang, alts);
  const out: Tok[] = [];
  let at = 0;
  for (let m = re.exec(code); m; m = re.exec(code)) {
    if (m[0] === "") {
      re.lastIndex++;
      continue;
    }
    if (m.index > at) out.push({ kind: "txt", text: code.slice(at, m.index) });
    if (m[1]) out.push({ kind: "cm", text: m[0] });
    else if (m[2]) out.push({ kind: "str", text: m[0] });
    else if (m[3]) out.push({ kind: "sym", text: m[0], sym: alts.find(([s]) => s === m[3])?.[1] });
    else if (m[4] || m[6]) out.push({ kind: "op", text: m[0] });
    else if (m[5]) out.push({ kind: "kw", text: m[0] });
    else out.push({ kind: "num", text: m[0] });
    at = m.index + m[0].length;
  }
  if (at < code.length) out.push({ kind: "txt", text: code.slice(at) });
  return out;
}

/** For each code line, the symbols whose spellings appear on it (lines with 2+ symbols meet). */
export function codeSymbolLines(code: string, symbols: SymbolDef[], lang = "js"): SymbolId[][] {
  return code
    .split("\n")
    .map((line) => [
      ...new Set(
        tokenize(line, symbols, lang)
          .filter((t) => t.kind === "sym" && t.sym)
          .map((t) => t.sym!),
      ),
    ])
    .filter((g) => g.length > 1);
}
