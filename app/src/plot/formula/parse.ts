// A small math parser for formulas people type: plain math (`1 - sqrt(1 - beta^2)`) or LaTeX
// (`A e^{-r/\lambda}\cos(k r - \omega t)`). It builds a tree and compiles it to closures; nothing
// is ever handed to eval or Function.

export type Node =
  | { t: "num"; v: number }
  | { t: "var"; name: string }
  | { t: "neg"; a: Node }
  | { t: "bin"; op: "+" | "-" | "*" | "/" | "^"; a: Node; b: Node; implicit?: boolean }
  | { t: "call"; fn: string; args: Node[] }
  | { t: "abs"; a: Node }
  /** One of his model's members, `fieldLab.coefficient` or `fieldLab.dipoleLag(r)`. */
  | { t: "model"; obj: string; member: string; args?: Node[] };

export class FormulaError extends Error {
  constructor(
    message: string,
    /** Character offset in the normalized text, when known. */
    readonly at?: number,
  ) {
    super(message);
  }
}

type Fn = (...a: number[]) => number;
const sec = (x: number) => 1 / Math.cos(x);
const csc = (x: number) => 1 / Math.sin(x);
const cot = (x: number) => 1 / Math.tan(x);
/** Built-in functions, with how many arguments each takes ([min, max]). */
export const FUNCTIONS: Record<string, [Fn, number, number]> = {
  sin: [Math.sin, 1, 1],
  cos: [Math.cos, 1, 1],
  tan: [Math.tan, 1, 1],
  sec: [sec, 1, 1],
  csc: [csc, 1, 1],
  cot: [cot, 1, 1],
  asin: [Math.asin, 1, 1],
  acos: [Math.acos, 1, 1],
  atan: [Math.atan, 1, 1],
  arcsin: [Math.asin, 1, 1],
  arccos: [Math.acos, 1, 1],
  arctan: [Math.atan, 1, 1],
  atan2: [Math.atan2, 2, 2],
  sinh: [Math.sinh, 1, 1],
  cosh: [Math.cosh, 1, 1],
  tanh: [Math.tanh, 1, 1],
  asinh: [Math.asinh, 1, 1],
  acosh: [Math.acosh, 1, 1],
  atanh: [Math.atanh, 1, 1],
  exp: [Math.exp, 1, 1],
  ln: [Math.log, 1, 1],
  log: [Math.log, 1, 1],
  log10: [Math.log10, 1, 1],
  log2: [Math.log2, 1, 1],
  sqrt: [Math.sqrt, 1, 1],
  cbrt: [Math.cbrt, 1, 1],
  nthroot: [(x, n) => (x < 0 && n % 2 === 1 ? -((-x) ** (1 / n)) : x ** (1 / n)), 2, 2],
  abs: [Math.abs, 1, 1],
  sign: [Math.sign, 1, 1],
  floor: [Math.floor, 1, 1],
  ceil: [Math.ceil, 1, 1],
  round: [Math.round, 1, 1],
  min: [Math.min, 1, 16],
  max: [Math.max, 1, 16],
  pow: [Math.pow, 2, 2],
  hypot: [Math.hypot, 1, 16],
};

export const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI };

// Own keys only: a typed name like "constructor" must never reach Object.prototype.
const isFn = (n: string) => Object.hasOwn(FUNCTIONS, n);
const isConst = (n: string) => Object.hasOwn(CONSTANTS, n);

export const GREEK = [
  "alpha",
  "beta",
  "gamma",
  "delta",
  "epsilon",
  "varepsilon",
  "zeta",
  "eta",
  "theta",
  "vartheta",
  "iota",
  "kappa",
  "lambda",
  "mu",
  "nu",
  "xi",
  "omicron",
  "rho",
  "sigma",
  "upsilon",
  "phi",
  "varphi",
  "chi",
  "psi",
  "omega",
  "Gamma",
  "Delta",
  "Theta",
  "Lambda",
  "Xi",
  "Pi",
  "Sigma",
  "Phi",
  "Psi",
  "Omega",
];
const GREEK_SET = new Set(GREEK);

// ---------------------------------------------------------------------------------------------
// LaTeX to plain text

const DROP = ["left", "right", "big", "Big", "bigg", "Bigg", "displaystyle", "mathrm", "operatorname"];
const SPACE = new Set([",", ";", ":", "!", " ", "quad", "qquad"]);

/** Whether the text reads as LaTeX (then letter runs are products of single letters). */
export const looksLatex = (s: string) => /\\[A-Za-z]|[{}]/.test(s);

function group(s: string, i: number): [string, number] {
  // A {...} group, or the next single character / command.
  while (s[i] === " ") i++;
  if (s[i] === "{") {
    let depth = 0;
    for (let j = i; j < s.length; j++) {
      if (s[j] === "{") depth++;
      else if (s[j] === "}" && --depth === 0) return [s.slice(i + 1, j), j + 1];
    }
    throw new FormulaError("A { has no matching }.", i);
  }
  if (s[i] === "\\") {
    const m = /^\\([A-Za-z]+|.)/.exec(s.slice(i));
    if (m) return [m[0], i + m[0].length];
  }
  if (i >= s.length) throw new FormulaError("Something is missing at the end.", i);
  return [s[i]!, i + 1];
}

/**
 * LaTeX to the plain syntax the parser reads. Fractions and roots become calls, `\alpha` becomes
 * `alpha`, subscripts join their letter (`r_{in}` -> `r_in`) and a run of letters becomes a product
 * of single letters (`kr` -> `k r`), as LaTeX means it.
 */
export function fromLatex(src: string): string {
  let out = "";
  let i = 0;
  const s = src;
  while (i < s.length) {
    const c = s[i]!;
    if (c === "\\") {
      const m = /^\\([A-Za-z]+|.)/.exec(s.slice(i));
      if (!m) throw new FormulaError("A lone backslash.", i);
      const cmd = m[1]!;
      i += m[0].length;
      if (SPACE.has(cmd) || DROP.includes(cmd)) {
        out += " ";
        continue;
      }
      if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
        const [a, j] = group(s, i);
        const [b, k] = group(s, j);
        out += ` ((${fromLatex(a)})/(${fromLatex(b)})) `;
        i = k;
      } else if (cmd === "sqrt") {
        let n: string | undefined;
        while (s[i] === " ") i++;
        if (s[i] === "[") {
          const e = s.indexOf("]", i);
          if (e < 0) throw new FormulaError("A [ has no matching ].", i);
          n = s.slice(i + 1, e);
          i = e + 1;
        }
        const [a, j] = group(s, i);
        out += n ? ` nthroot(${fromLatex(a)}, ${fromLatex(n)}) ` : ` sqrt(${fromLatex(a)}) `;
        i = j;
      } else if (cmd === "cdot" || cmd === "times" || cmd === "ast") out += "*";
      else if (cmd === "div") out += "/";
      else if (cmd === "infty") throw new FormulaError("Infinity can't be plotted.", i);
      else if (cmd === "{" || cmd === "}") out += cmd === "{" ? "(" : ")";
      else if (cmd === "|") out += "|";
      else if (isFn(cmd) || GREEK_SET.has(cmd) || cmd === "pi" || cmd === "tau") out += ` ${cmd} `;
      else throw new FormulaError(`\\${cmd} isn't something this can plot.`, i - m[0].length);
      continue;
    }
    if (c === "_") {
      const [sub, j] = group(s, i + 1);
      const clean = sub.replace(/\\/g, "").replace(/\s+/g, "");
      if (!/^[A-Za-z0-9]+$/.test(clean))
        throw new FormulaError("A subscript can only hold letters and digits.", i);
      out = `${out.trimEnd()}_${clean} `;
      i = j;
      continue;
    }
    if (c === "^") {
      const [sup, j] = group(s, i + 1);
      out += `^(${fromLatex(sup)})`;
      i = j;
      continue;
    }
    if (c === "{") out += "(";
    else if (c === "}") out += ")";
    else if (/[A-Za-z]/.test(c)) {
      // A run of letters: products of single letters, except a function name written plainly.
      const m = /^[A-Za-z]+/.exec(s.slice(i))![0];
      if (isFn(m) && s[i + m.length] === "(") out += ` ${m}`;
      else out += ` ${m.split("").join(" ")} `;
      i += m.length;
      continue;
    } else out += c;
    i++;
  }
  return out.replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------------------------
// Tokens and parsing

type Tok =
  | { k: "num"; v: number; at: number }
  | { k: "id"; v: string; at: number }
  | { k: "op"; v: string; at: number }
  | { k: "end"; at: number };

function tokenize(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i));
    if (num) {
      out.push({ k: "num", v: Number(num[0]), at: i });
      i += num[0].length;
      continue;
    }
    const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
    if (id) {
      out.push({ k: "id", v: id[0], at: i });
      i += id[0].length;
      continue;
    }
    if (c === "*" && s[i + 1] === "*") {
      out.push({ k: "op", v: "^", at: i });
      i += 2;
      continue;
    }
    if ("+-*/^(),.|".includes(c)) {
      out.push({ k: "op", v: c === "−" ? "-" : c, at: i });
      i++;
      continue;
    }
    if (c === "−" || c === "·" || c === "×") {
      out.push({ k: "op", v: c === "−" ? "-" : "*", at: i });
      i++;
      continue;
    }
    throw new FormulaError(`"${c}" isn't part of a formula.`, i);
  }
  out.push({ k: "end", at: s.length });
  return out;
}

class Parser {
  i = 0;
  constructor(readonly toks: Tok[]) {}
  peek() {
    return this.toks[this.i]!;
  }
  next() {
    return this.toks[this.i++]!;
  }
  isOp(v: string, t = this.peek()) {
    return t.k === "op" && t.v === v;
  }
  expect(v: string) {
    const t = this.next();
    if (t.k !== "op" || t.v !== v)
      throw new FormulaError(
        t.k === "end" ? `A "${v}" is missing at the end.` : `Expected "${v}" here.`,
        t.at,
      );
  }

  expr(): Node {
    let a = this.term();
    while (this.isOp("+") || this.isOp("-")) {
      const op = (this.next() as { v: string }).v as "+" | "-";
      a = { t: "bin", op, a, b: this.term() };
    }
    return a;
  }

  /** Can the next token start a factor (for implicit multiplication)? */
  startsFactor() {
    const t = this.peek();
    return t.k === "num" || t.k === "id" || this.isOp("(") || (this.isOp("|") && !this.inAbs);
  }
  inAbs = false;

  term(): Node {
    let a = this.unary();
    for (;;) {
      if (this.isOp("*") || this.isOp("/")) {
        const op = (this.next() as { v: string }).v as "*" | "/";
        a = { t: "bin", op, a, b: this.unary() };
      } else if (this.startsFactor()) a = { t: "bin", op: "*", a, b: this.power(), implicit: true };
      else return a;
    }
  }

  unary(): Node {
    if (this.isOp("-")) {
      this.next();
      return { t: "neg", a: this.unary() };
    }
    if (this.isOp("+")) {
      this.next();
      return this.unary();
    }
    return this.power();
  }

  power(): Node {
    const base = this.primary();
    if (this.isOp("^")) {
      this.next();
      return { t: "bin", op: "^", a: base, b: this.unary() };
    }
    return base;
  }

  args(): Node[] {
    this.expect("(");
    const out: Node[] = [];
    if (this.isOp(")")) {
      this.next();
      return out;
    }
    const abs = this.inAbs;
    this.inAbs = false;
    out.push(this.expr());
    while (this.isOp(",")) {
      this.next();
      out.push(this.expr());
    }
    this.inAbs = abs;
    this.expect(")");
    return out;
  }

  primary(): Node {
    const t = this.next();
    if (t.k === "num") return { t: "num", v: t.v };
    if (t.k === "end") throw new FormulaError("The formula ends too early.", t.at);
    if (t.k === "op") {
      if (t.v === "(") {
        const abs = this.inAbs;
        this.inAbs = false;
        const e = this.expr();
        this.inAbs = abs;
        this.expect(")");
        return e;
      }
      if (t.v === "|" && !this.inAbs) {
        this.inAbs = true;
        const e = this.expr();
        this.inAbs = false;
        this.expect("|");
        return { t: "abs", a: e };
      }
      throw new FormulaError(`"${t.v}" can't go here.`, t.at);
    }
    const name = t.v;
    if (this.isOp(".")) {
      this.next();
      const m = this.next();
      if (m.k !== "id") throw new FormulaError(`Expected a name after "${name}.".`, m.at);
      return this.isOp("(")
        ? { t: "model", obj: name, member: m.v, args: this.args() }
        : { t: "model", obj: name, member: m.v };
    }
    const fn = isFn(name) ? FUNCTIONS[name] : undefined;
    if (fn) {
      if (this.isOp("(")) {
        const args = this.args();
        if (args.length < fn[1] || args.length > fn[2])
          throw new FormulaError(
            `${name} takes ${fn[1] === fn[2] ? fn[1] : `${fn[1]} to ${fn[2]}`} argument${fn[2] > 1 ? "s" : ""}.`,
            t.at,
          );
        return { t: "call", fn: name, args };
      }
      if (fn[1] !== 1) throw new FormulaError(`${name} needs (…) around its arguments.`, t.at);
      // `\sin x` or `sin 2x`: the function takes the next factor.
      if (!this.startsFactor()) throw new FormulaError(`${name} needs something to act on.`, t.at);
      return { t: "call", fn: name, args: [this.power()] };
    }
    if (isConst(name)) return { t: "num", v: CONSTANTS[name]! };
    return { t: "var", name };
  }
}

export interface Parsed {
  ast: Node;
  /** The name on the left of `=`, if the formula had one (`z(r, t) = ...` gives "z"). */
  lhs?: string;
  /** Free variables, in the order they first appear. */
  vars: string[];
  /** Model members it reads, "fieldLab.dipoleLag". */
  model: string[];
  latex: boolean;
}

/** Parses plain math or LaTeX. Throws FormulaError with a readable message. */
export function parseFormula(input: string): Parsed {
  const src = input.trim();
  if (!src) throw new FormulaError("Type a formula.");
  let rhs = src;
  let lhs: string | undefined;
  const eq = src.lastIndexOf("=");
  if (eq >= 0) {
    rhs = src.slice(eq + 1);
    const m = /^\s*\\?([A-Za-z][A-Za-z0-9_]*)/.exec(src.slice(0, eq));
    lhs = m?.[1];
    if (!rhs.trim()) throw new FormulaError("Nothing after the = sign.");
  }
  const latex = looksLatex(rhs);
  const text = latex ? fromLatex(rhs) : rhs;
  const p = new Parser(tokenize(text));
  const ast = p.expr();
  const rest = p.peek();
  if (rest.k !== "end")
    throw new FormulaError(
      rest.k === "op" && rest.v === ")" ? "A ) has no matching (." : "Unexpected text here.",
      rest.at,
    );
  const vars: string[] = [];
  const model: string[] = [];
  walk(ast, (n) => {
    if (n.t === "var" && !vars.includes(n.name)) vars.push(n.name);
    if (n.t === "model" && !model.includes(`${n.obj}.${n.member}`)) model.push(`${n.obj}.${n.member}`);
  });
  return { ast, lhs, vars, model, latex };
}

export function walk(n: Node, f: (n: Node) => void) {
  f(n);
  if (n.t === "neg" || n.t === "abs") walk(n.a, f);
  else if (n.t === "bin") {
    walk(n.a, f);
    walk(n.b, f);
  } else if (n.t === "call") for (const a of n.args) walk(a, f);
  else if (n.t === "model") for (const a of n.args ?? []) walk(a, f);
}

// ---------------------------------------------------------------------------------------------
// Evaluation

export type Env = Record<string, number>;
/** Looks up a model member; returns its value or a function. Throws if it isn't allowed. */
export type ModelLookup = (obj: string, member: string) => number | ((...a: number[]) => unknown);

const num = (v: unknown, what: string): number => {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  throw new FormulaError(`${what} doesn't give a number.`);
};

/** Compiles to a closure. Unknown variables read as NaN; a model error becomes NaN at that point. */
export function compile(ast: Node, model?: ModelLookup): (env: Env) => number {
  const c = (n: Node): ((e: Env) => number) => {
    switch (n.t) {
      case "num": {
        const v = n.v;
        return () => v;
      }
      case "var": {
        const k = n.name;
        return (e) => (Object.hasOwn(e, k) ? e[k]! : Number.NaN);
      }
      case "neg": {
        const a = c(n.a);
        return (e) => -a(e);
      }
      case "abs": {
        const a = c(n.a);
        return (e) => Math.abs(a(e));
      }
      case "bin": {
        const a = c(n.a);
        const b = c(n.b);
        switch (n.op) {
          case "+":
            return (e) => a(e) + b(e);
          case "-":
            return (e) => a(e) - b(e);
          case "*":
            return (e) => a(e) * b(e);
          case "/":
            return (e) => a(e) / b(e);
          case "^":
            return (e) => a(e) ** b(e);
        }
        break;
      }
      case "call": {
        const f = FUNCTIONS[n.fn]![0];
        const args = n.args.map(c);
        if (args.length === 1) {
          const a = args[0]!;
          return (e) => f(a(e));
        }
        return (e) => f(...args.map((a) => a(e)));
      }
      case "model": {
        if (!model) throw new FormulaError(`${n.obj}.${n.member}: his model isn't loaded here.`);
        const name = `${n.obj}.${n.member}`;
        const v = model(n.obj, n.member);
        if (!n.args) {
          if (typeof v === "function") throw new FormulaError(`${name} is a function: call it, ${name}(…).`);
          const k = v;
          return () => k;
        }
        if (typeof v !== "function") throw new FormulaError(`${name} is a number, not a function.`);
        const args = n.args.map(c);
        return (e) => {
          try {
            return num(v(...args.map((a) => a(e))), name);
          } catch {
            return Number.NaN;
          }
        };
      }
    }
    throw new FormulaError("Unknown formula part.");
  };
  return c(ast);
}

// ---------------------------------------------------------------------------------------------
// Back to TeX, for the preview

/** TeX for a variable name: `lambda` -> `\lambda`, `r_in` -> `r_{in}`. */
export function varTex(name: string): string {
  const [base, ...sub] = name.split("_");
  const b = GREEK_SET.has(base!) ? `\\${base}` : base!.length > 1 ? `\\mathit{${base}}` : base!;
  return sub.length ? `${b}_{${sub.join("_")}}` : b;
}

const PREC: Record<Node["t"], number> = { num: 9, var: 9, call: 9, abs: 9, model: 9, neg: 4, bin: 0 };
const prec = (n: Node) =>
  n.t === "bin" ? (n.op === "+" || n.op === "-" ? 1 : n.op === "^" ? 5 : 3) : PREC[n.t];

const TEX_FN: Record<string, string> = { log: "\\ln", asin: "\\arcsin", acos: "\\arccos", atan: "\\arctan" };

/** TeX of the tree; `sym(name, tex)` wraps each variable (e.g. in `\sym{id}{tex}`). */
export function toTex(n: Node, sym: (name: string, tex: string) => string = (_, t) => t): string {
  const go = (m: Node): string => toTex(m, sym);
  const wrap = (m: Node, p: number) => (prec(m) < p ? `\\left(${go(m)}\\right)` : go(m));
  switch (n.t) {
    case "num": {
      if (n.v === Math.PI) return "\\pi";
      if (n.v === Math.E) return "e";
      const s = String(Number(n.v.toPrecision(6)));
      const m = /^(-?[\d.]+)e([+-]\d+)$/.exec(s);
      return m ? `${m[1]}\\times10^{${Number(m[2])}}` : s;
    }
    case "var":
      return sym(n.name, varTex(n.name));
    case "neg":
      return `-${wrap(n.a, 4)}`;
    case "abs":
      return `\\left|${go(n.a)}\\right|`;
    case "model":
      return `\\mathtt{${n.obj}.${n.member}}${n.args ? `\\left(${n.args.map(go).join(", ")}\\right)` : ""}`;
    case "call": {
      if (n.fn === "sqrt") return `\\sqrt{${go(n.args[0]!)}}`;
      if (n.fn === "nthroot") return `\\sqrt[${go(n.args[1]!)}]{${go(n.args[0]!)}}`;
      if (n.fn === "exp") return `e^{${go(n.args[0]!)}}`;
      if (n.fn === "abs") return `\\left|${go(n.args[0]!)}\\right|`;
      const name =
        TEX_FN[n.fn] ??
        ([
          "sin",
          "cos",
          "tan",
          "sec",
          "csc",
          "cot",
          "sinh",
          "cosh",
          "tanh",
          "exp",
          "ln",
          "min",
          "max",
          "arcsin",
          "arccos",
          "arctan",
        ].includes(n.fn)
          ? `\\${n.fn}`
          : `\\operatorname{${n.fn}}`);
      return `${name}\\left(${n.args.map(go).join(", ")}\\right)`;
    }
    case "bin": {
      switch (n.op) {
        case "+":
          return `${go(n.a)} + ${wrap(n.b, 1)}`;
        case "-":
          return `${go(n.a)} - ${wrap(n.b, 2)}`;
        case "/":
          return `\\frac{${go(n.a)}}{${go(n.b)}}`;
        case "^":
          return n.a.t === "num" && n.a.v === Math.E ? `e^{${go(n.b)}}` : `{${wrap(n.a, 6)}}^{${go(n.b)}}`;
        case "*": {
          const a = wrap(n.a, 3);
          const b = wrap(n.b, 3);
          // A dot only where juxtaposition would read as one number.
          const dot = /\d$/.test(a) && /^[\d.]/.test(b);
          return `${a}${dot ? " \\cdot " : "\\,"}${b}`;
        }
      }
    }
  }
}
