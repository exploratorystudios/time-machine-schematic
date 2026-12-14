// LaTeX <-> rich document (TipTap/ProseMirror JSON) for the subset the Word-like editor edits.
// Anything outside the subset becomes a raw LaTeX block or inline chip holding the exact source,
// so a round trip never drops content.

export interface PMMark {
  type: string;
  attrs?: Record<string, unknown>;
}
export interface PMNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: PMNode[];
  marks?: PMMark[];
  text?: string;
}
export interface TexDoc {
  /** 1-based source line where each top-level block starts (parse only). */
  starts?: number[];
  /** Everything up to and including the \begin{document} line. Empty for a fragment. */
  preamble: string;
  doc: PMNode;
  /** \end{document} and anything after it. */
  postamble: string;
}

const HEADINGS: Record<string, number> = { section: 1, subsection: 2, subsubsection: 3 };
const HEADING_CMD = ["", "section", "subsection", "subsubsection"];
const MATH_ENVS = new Set([
  "equation",
  "equation*",
  "align",
  "align*",
  "gather",
  "gather*",
  "multline",
  "multline*",
  "eqnarray",
  "eqnarray*",
]);
const CONTAINER_ENVS = new Set(["abstract", "quote", "quotation", "center"]);
const LIST_ENVS: Record<string, string> = { itemize: "bulletList", enumerate: "orderedList" };
const BLOCK_CMDS =
  /^\\(maketitle|tableofcontents|listoffigures|listoftables|newpage|clearpage|cleardoublepage|appendix|bibliography|bibliographystyle|printbibliography|addbibresource|label|vspace|vfill|medskip|bigskip|smallskip|input|include|newcommand|renewcommand|setlength|thispagestyle|pagestyle|hrule|par)\b/;
const CITE_CMDS = new Set(["cite", "citep", "citet", "citealp", "citeauthor", "citeyear"]);
const MARK_CMDS: Record<string, PMMark> = {
  textbf: { type: "bold" },
  textit: { type: "italic", attrs: { cmd: "textit" } },
  emph: { type: "italic", attrs: { cmd: "emph" } },
  texttt: { type: "code" },
};
const TEXT_CHARS: Record<string, string> = {
  textbackslash: "\\",
  textasciitilde: "~",
  textasciicircum: "^",
};

// ---------------------------------------------------------------------------------------------
// scanning helpers

/** Index just past the brace group starting at `open` (s[open] === "{"), or -1. */
export function matchGroup(s: string, open: number, o = "{", c = "}"): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const ch = s[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (ch === "%" && o === "{") {
      const nl = s.indexOf("\n", i);
      if (nl === -1) return -1;
      i = nl;
      continue;
    }
    if (ch === o) depth++;
    else if (ch === c) {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

/** Index just past the \end{env} matching the \begin{env} at `start`, or -1. */
function matchEnv(s: string, start: number, env: string): number {
  const esc = env.replace(/[*]/g, "\\*");
  const re = new RegExp(`\\\\(begin|end)\\{${esc}\\}`, "g");
  re.lastIndex = start;
  let depth = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (isEscaped(s, m.index) || inComment(s, m.index)) continue;
    depth += m[1] === "begin" ? 1 : -1;
    if (depth === 0) return m.index + m[0].length;
  }
  return -1;
}

function isEscaped(s: string, i: number): boolean {
  let n = 0;
  for (let j = i - 1; j >= 0 && s[j] === "\\"; j--) n++;
  return n % 2 === 1;
}

function inComment(s: string, i: number): boolean {
  const ls = s.lastIndexOf("\n", i - 1) + 1;
  for (let j = ls; j < i; j++) if (s[j] === "%" && !isEscaped(s, j)) return true;
  return false;
}

function lineEnd(s: string, i: number): number {
  const nl = s.indexOf("\n", i);
  return nl === -1 ? s.length : nl;
}

/** Splits `s` on a delimiter at brace/env depth 0 (unescaped). */
function splitTop(s: string, delim: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let last = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "\\") {
      if (s.startsWith("\\begin{", i)) depth++;
      else if (s.startsWith("\\end{", i)) depth--;
      if (depth === 0 && s.startsWith(delim, i) && delim.startsWith("\\")) {
        const after = s[i + delim.length] ?? "";
        if (!/[a-zA-Z]/.test(after) || !/[a-zA-Z]$/.test(delim)) {
          out.push(s.slice(last, i));
          last = i + delim.length;
          i = last - 1;
          continue;
        }
      }
      i++;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
    else if (depth === 0 && s.startsWith(delim, i)) {
      out.push(s.slice(last, i));
      last = i + delim.length;
      i = last - 1;
    }
  }
  out.push(s.slice(last));
  return out;
}

const raw = (latex: string): PMNode => ({ type: "rawBlock", attrs: { latex } });
const para = (content: PMNode[]): PMNode =>
  content.length ? { type: "paragraph", content } : { type: "paragraph" };

// ---------------------------------------------------------------------------------------------
// parse

export function parseTex(src: string): TexDoc {
  const begin = /^[ \t]*\\begin\{document\}[^\n]*\n?/m.exec(src);
  if (!begin) {
    const starts: number[] = [];
    return { preamble: "", doc: { type: "doc", content: parseBlocks(src, starts) }, postamble: "", starts };
  }
  const bodyStart = begin.index + begin[0].length;
  const endRe = /^[ \t]*\\end\{document\}/m;
  const rest = src.slice(bodyStart);
  const end = endRe.exec(rest);
  const body = end ? rest.slice(0, end.index) : rest;
  const offset = src.slice(0, bodyStart).split("\n").length - 1;
  const starts: number[] = [];
  const content = parseBlocks(body, starts);
  return {
    preamble: src.slice(0, bodyStart),
    doc: { type: "doc", content },
    postamble: end ? rest.slice(end.index) : "",
    starts: starts.map((l) => l + offset),
  };
}

export function parseBlocks(src: string, starts?: number[]): PMNode[] {
  const out: PMNode[] = [];
  let pos = 0;
  // Records the source line of every top-level block as it is pushed.
  const blocks = {
    push: (...nodes: PMNode[]) => {
      if (starts) {
        const line = src.slice(0, pos).split("\n").length;
        for (const _ of nodes) starts.push(line);
      }
      return out.push(...nodes);
    },
  };
  const n = src.length;
  while (pos < n) {
    if (src.slice(pos, lineEnd(src, pos)).trim() === "") {
      pos = lineEnd(src, pos) + 1;
      continue;
    }
    while (pos < n && (src[pos] === " " || src[pos] === "\t")) pos++;
    if (pos >= n) break;
    const le = lineEnd(src, pos);
    const line = src.slice(pos, le);

    if (line.startsWith("%")) {
      let end = le;
      while (end < n) {
        const nxt = src.slice(end + 1, lineEnd(src, end + 1));
        if (!nxt.trimStart().startsWith("%")) break;
        end = lineEnd(src, end + 1);
      }
      blocks.push(raw(src.slice(pos, end).replace(/\s+$/, "")));
      pos = end + 1;
      continue;
    }

    const head = /^\\(section|subsection|subsubsection)(\*?)\{/.exec(line);
    if (head) {
      const open = pos + head[0].length - 1;
      const close = matchGroup(src, open);
      const tail = close === -1 ? null : src.slice(close, lineEnd(src, close));
      const lab = tail === null ? null : /^\s*(?:\\label\{([^{}]*)\})?\s*$/.exec(tail);
      if (close !== -1 && lab) {
        blocks.push({
          type: "heading",
          attrs: {
            level: HEADINGS[head[1] ?? "section"],
            starred: head[2] === "*",
            label: lab[1] ?? null,
          },
          content: parseInline(src.slice(open + 1, close - 1)),
        });
        pos = lineEnd(src, close) + 1;
        continue;
      }
    }

    const env = /^\\begin\{([^{}]+)\}/.exec(line);
    if (env?.[1]) {
      const name = env[1];
      const end = matchEnv(src, pos, name);
      if (end !== -1) {
        const block = src.slice(pos, end);
        blocks.push(...parseEnv(name, block));
        pos = end;
        // stuff after \end{env} on the same line is parsed as the next block
        if (src.slice(pos, lineEnd(src, pos)).trim() === "") pos = lineEnd(src, pos) + 1;
        continue;
      }
    }

    if (line.startsWith("\\[") || line.startsWith("$$")) {
      const close = line.startsWith("\\[") ? "\\]" : "$$";
      const end = src.indexOf(close, pos + 2);
      if (end !== -1 && src.slice(end + 2, lineEnd(src, end + 2)).trim() === "") {
        blocks.push({
          type: "mathDisplay",
          attrs: { env: close === "\\]" ? "\\[" : "$$", latex: trimNl(src.slice(pos + 2, end)) },
        });
        pos = lineEnd(src, end + 2) + 1;
        continue;
      }
    }

    if (BLOCK_CMDS.test(line)) {
      blocks.push(raw(line.replace(/\s+$/, "")));
      pos = le + 1;
      continue;
    }

    // paragraph: lines up to a blank line or the start of another block
    let end = le;
    while (end < n) {
      const ns = end + 1;
      const next = src.slice(ns, lineEnd(src, ns)).trimStart();
      if (ns >= n || next === "" || startsBlock(next)) break;
      end = lineEnd(src, ns);
    }
    const text = src.slice(pos, end);
    blocks.push(para(parseInline(text.trim())));
    pos = end + 1;
  }
  return out;
}

function startsBlock(line: string): boolean {
  return (
    /^\\(section|subsection|subsubsection)\*?\{/.test(line) ||
    /^\\begin\{/.test(line) ||
    line.startsWith("\\[") ||
    line.startsWith("$$") ||
    BLOCK_CMDS.test(line)
  );
}

function trimNl(s: string): string {
  return s.replace(/^[ \t]*\n/, "").replace(/\n[ \t]*$/, "");
}

function parseEnv(name: string, block: string): PMNode[] {
  const head = `\\begin{${name}}`;
  const foot = `\\end{${name}}`;
  const inner = block.slice(head.length, block.length - foot.length);

  if (MATH_ENVS.has(name)) return [{ type: "mathDisplay", attrs: { env: name, latex: trimNl(inner) } }];
  if (CONTAINER_ENVS.has(name) && !inner.startsWith("[") && !inner.startsWith("{"))
    return [{ type: "envBlock", attrs: { env: name }, content: orPara(parseBlocks(inner)) }];
  if (LIST_ENVS[name]) {
    const list = parseList(name, inner);
    if (list) return [list];
  }
  if (name === "figure") {
    const fig = parseFigure(inner);
    if (fig) return [fig];
  }
  if (name === "table") {
    const tab = parseTable(inner);
    if (tab) return [tab];
  }
  return [raw(block)];
}

function orPara(blocks: PMNode[]): PMNode[] {
  return blocks.length ? blocks : [para([])];
}

function parseList(name: string, inner: string): PMNode | null {
  if (/^\s*\[/.test(inner)) return null;
  const parts = splitTop(inner, "\\item");
  if ((parts[0] ?? "").trim() !== "") return null;
  const items: PMNode[] = [];
  for (const part of parts.slice(1)) {
    if (/^\s*\[/.test(part)) return null;
    // the serializer indents item continuation lines by two spaces; undo exactly that
    const body = part.replace(/^[ \t]/, "").replace(/\n {2}/g, "\n");
    items.push({ type: "listItem", content: orPara(parseBlocks(body)) });
  }
  if (!items.length) return null;
  return { type: LIST_ENVS[name] as string, content: items };
}

interface Float {
  placement: string;
  centered: boolean;
  comment: string;
  lines: string[];
}

/** Reads the optional [placement], \centering and leading % comments of a float body. */
function floatHead(inner: string): Float {
  let rest = inner;
  let placement = "";
  const pm = /^\[([^\]]*)\]/.exec(rest);
  if (pm) {
    placement = pm[1] ?? "";
    rest = rest.slice(pm[0].length);
  }
  const lines = rest
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "");
  let centered = false;
  if (lines[0] === "\\centering") {
    centered = true;
    lines.shift();
  }
  const comments: string[] = [];
  while (lines[0]?.startsWith("%")) comments.push((lines.shift() as string).replace(/^%\s?/, ""));
  return { placement, centered, comment: comments.join("\n"), lines };
}

/** `\cmd{arg}` filling a whole line; returns the arg or null. */
function lineArg(line: string | undefined, cmd: string): string | null {
  if (!line?.startsWith(`\\${cmd}{`)) return null;
  const close = matchGroup(line, cmd.length + 1);
  return close === line.length ? line.slice(cmd.length + 2, -1) : null;
}

function parseFigure(inner: string): PMNode | null {
  const f = floatHead(inner);
  const g = /^\\includegraphics(?:\[([^\]]*)\])?\{([^{}]+)\}$/.exec(f.lines[0] ?? "");
  if (!g) return null;
  let i = 1;
  const caption = lineArg(f.lines[i], "caption");
  if (caption !== null) i++;
  const label = lineArg(f.lines[i], "label");
  if (label !== null) i++;
  if (i !== f.lines.length) return null;
  return {
    type: "figure",
    attrs: {
      src: g[2],
      options: g[1] ?? null,
      caption,
      label,
      placement: f.placement,
      centered: f.centered,
      comment: f.comment,
    },
  };
}

function parseTable(inner: string): PMNode | null {
  const f = floatHead(inner);
  let i = 0;
  let caption = lineArg(f.lines[i], "caption");
  const captionTop = caption !== null;
  if (captionTop) i++;
  const tb = /^\\begin\{tabular\}\{([^{}]*)\}$/.exec(f.lines[i] ?? "");
  if (!tb) return null;
  const endIdx = f.lines.indexOf("\\end{tabular}", i);
  if (endIdx === -1) return null;
  const body = f.lines.slice(i + 1, endIdx).join("\n");
  i = endIdx + 1;
  if (!captionTop) {
    caption = lineArg(f.lines[i], "caption");
    if (caption !== null) i++;
  }
  const label = lineArg(f.lines[i], "label");
  if (label !== null) i++;
  if (i !== f.lines.length) return null;

  const RULE = /^\\(hline|toprule|midrule|bottomrule)\s*/;
  const rows: string[][] = [];
  const rules: string[] = [""];
  const segs = splitTop(body, "\\\\");
  for (const [k, seg0] of segs.entries()) {
    let seg = seg0.trim();
    const found: string[] = [];
    for (let m = RULE.exec(seg); m; m = RULE.exec(seg)) {
      found.push(`\\${m[1]}`);
      seg = seg.slice(m[0].length);
    }
    rules[rows.length] = [rules[rows.length], ...found].filter(Boolean).join(" ");
    if (seg === "") {
      if (k < segs.length - 1) return null; // an empty row
      continue;
    }
    if (/\\(cline|multicolumn|multirow|cmidrule)/.test(seg) || k === segs.length - 1) return null;
    rows.push(splitTop(seg, "&").map((c) => c.trim()));
    rules[rows.length] = "";
  }
  if (!rows.length) return null;
  return {
    type: "table",
    attrs: {
      colspec: tb[1],
      rows,
      rules,
      caption,
      captionTop,
      label,
      placement: f.placement,
      centered: f.centered,
      comment: f.comment,
    },
  };
}

export function parseInline(s: string, marks: PMMark[] = []): PMNode[] {
  const out: PMNode[] = [];
  let buf = "";
  const withMarks = (node: PMNode): PMNode => (marks.length ? { ...node, marks: [...marks] } : node);
  const flush = () => {
    if (!buf) return;
    const prev = out[out.length - 1];
    if (prev?.type === "text" && sameMarks(prev.marks, marks)) prev.text += buf;
    else out.push(withMarks({ type: "text", text: buf }));
    buf = "";
  };
  const push = (node: PMNode) => {
    flush();
    out.push(withMarks(node));
  };
  const rawInline = (latex: string) => push({ type: "rawInline", attrs: { latex } });

  let i = 0;
  while (i < s.length) {
    const ch = s[i] as string;
    if (ch === "\\") {
      const nx = s[i + 1] ?? "";
      if (nx && "%&#_$}{".includes(nx)) {
        buf += nx;
        i += 2;
      } else if (nx === "\\") {
        if (s[i + 2] === "[" || s[i + 2] === "*") {
          rawInline("\\\\");
          i += 2;
          continue;
        }
        push({ type: "hardBreak" });
        i += 2;
        while (s[i] === " " || s[i] === "\n" || s[i] === "\t") i++;
      } else if (nx === "(") {
        const end = s.indexOf("\\)", i + 2);
        if (end === -1) {
          rawInline(s.slice(i));
          break;
        }
        push({ type: "mathInline", attrs: { latex: s.slice(i + 2, end), delim: "paren" } });
        i = end + 2;
      } else if (/[a-zA-Z]/.test(nx)) {
        const m = /^\\([a-zA-Z]+)(\*?)/.exec(s.slice(i)) as RegExpExecArray;
        const name = m[1] as string;
        let j = i + m[0].length;
        const mark = MARK_CMDS[name];
        if (mark && !m[2] && s[j] === "{") {
          const close = matchGroup(s, j);
          if (close !== -1) {
            flush();
            out.push(...mergeInto(out, parseInline(s.slice(j + 1, close - 1), [...marks, mark])));
            i = close;
            continue;
          }
        }
        if (CITE_CMDS.has(name) && !m[2] && s[j] === "{") {
          const close = matchGroup(s, j);
          if (close !== -1) {
            push({ type: "citation", attrs: { cmd: name, keys: s.slice(j + 1, close - 1) } });
            i = close;
            continue;
          }
        }
        if (TEXT_CHARS[name] && !m[2]) {
          buf += TEXT_CHARS[name];
          i = s.startsWith("{}", j) ? j + 2 : j;
          if (!s.startsWith("{}", j)) while (s[i] === " ") i++;
          continue;
        }
        // any other command: keep it and its immediate [..]/{..} arguments verbatim
        while (s[j] === "[" || s[j] === "{") {
          const close = s[j] === "[" ? matchGroup(s, j, "[", "]") : matchGroup(s, j);
          if (close === -1) break;
          j = close;
        }
        rawInline(s.slice(i, j));
        i = j;
      } else {
        rawInline(s.slice(i, i + 2));
        i += 2;
      }
    } else if (ch === "$") {
      if (s[i + 1] === "$") {
        const end = s.indexOf("$$", i + 2);
        const stop = end === -1 ? s.length : end + 2;
        rawInline(s.slice(i, stop));
        i = stop;
        continue;
      }
      let end = i + 1;
      while (end < s.length && (s[end] !== "$" || isEscaped(s, end))) end++;
      if (end >= s.length) {
        rawInline(s.slice(i));
        break;
      }
      push({ type: "mathInline", attrs: { latex: s.slice(i + 1, end), delim: "dollar" } });
      i = end + 1;
    } else if (ch === "%") {
      const nl = s.indexOf("\n", i);
      const stop = nl === -1 ? s.length : nl + 1;
      rawInline(s.slice(i, stop));
      i = stop;
    } else if (ch === "{") {
      const close = matchGroup(s, i);
      const stop = close === -1 ? s.length : close;
      rawInline(s.slice(i, stop));
      i = stop;
    } else if (ch === "~") {
      buf += "\u00a0";
      i++;
    } else if (/\s/.test(ch)) {
      // a whitespace run is one space, unless it follows a comment (which kept its newline)
      while (i < s.length && /\s/.test(s[i] as string)) i++;
      const prev = out[out.length - 1];
      const afterComment = !buf && prev?.type === "rawInline" && String(prev.attrs?.latex).endsWith("\n");
      if (!afterComment) buf += " ";
    } else {
      buf += ch;
      i++;
    }
  }
  flush();
  return out;
}

function mergeInto(out: PMNode[], nodes: PMNode[]): PMNode[] {
  const first = nodes[0];
  const prev = out[out.length - 1];
  if (first?.type === "text" && prev?.type === "text" && sameMarks(prev.marks, first.marks)) {
    prev.text += first.text ?? "";
    return nodes.slice(1);
  }
  return nodes;
}

function sameMarks(a: PMMark[] | undefined, b: PMMark[] | undefined): boolean {
  return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
}

// ---------------------------------------------------------------------------------------------
// serialize

export interface Serialized {
  text: string;
  /** For each top-level block: [firstLine, lastLine], 1-based in `text`. */
  lines: [number, number][];
}

export function serializeTex(d: TexDoc): Serialized {
  const blocks = (d.doc.content ?? []).map((b) => serializeBlock(b));
  const lead = d.preamble ? `${d.preamble}\n` : "";
  let line = lead.split("\n").length;
  const lines: [number, number][] = blocks.map((b) => {
    const span = b.split("\n").length;
    const r: [number, number] = [line, line + span - 1];
    line += span + 1;
    return r;
  });
  const body = blocks.length ? `${blocks.join("\n\n")}\n` : "";
  const text = d.preamble ? `${lead}${body}\n${d.postamble}` : body;
  return { text, lines };
}

export function serializeBlocks(nodes: PMNode[]): string {
  return nodes.map((b) => serializeBlock(b)).join("\n\n");
}

function serializeBlock(node: PMNode): string {
  const a = node.attrs ?? {};
  switch (node.type) {
    case "paragraph":
      return serializeInline(node.content ?? []);
    case "heading": {
      const cmd = HEADING_CMD[Number(a.level) || 1] ?? "section";
      const label = a.label ? `\\label{${a.label}}` : "";
      return `\\${cmd}${a.starred ? "*" : ""}{${serializeInline(node.content ?? [])}}${label}`;
    }
    case "bulletList":
    case "orderedList": {
      const env = node.type === "bulletList" ? "itemize" : "enumerate";
      const items = (node.content ?? []).map(
        (it) => `  \\item ${serializeBlocks(it.content ?? []).replace(/\n(?!\n)/g, "\n  ")}`,
      );
      return `\\begin{${env}}\n${items.join("\n")}\n\\end{${env}}`;
    }
    case "mathDisplay": {
      const env = String(a.env ?? "equation");
      const latex = String(a.latex ?? "");
      if (env === "\\[") return `\\[\n${latex}\n\\]`;
      if (env === "$$") return `$$\n${latex}\n$$`;
      return `\\begin{${env}}\n${latex}\n\\end{${env}}`;
    }
    case "envBlock": {
      const env = String(a.env ?? "quote");
      return `\\begin{${env}}\n${serializeBlocks(node.content ?? [])}\n\\end{${env}}`;
    }
    case "figure":
      return figureTex(a as unknown as FigureAttrs);
    case "table":
      return tableTex(a as unknown as TableAttrs);
    case "rawBlock":
      return String(a.latex ?? "");
    default:
      return serializeInline(node.content ?? []);
  }
}

export interface FigureAttrs {
  src: string;
  options: string | null;
  caption: string | null;
  label: string | null;
  placement: string;
  centered: boolean;
  comment: string;
}

export function figureTex(a: FigureAttrs): string {
  const out = [`\\begin{figure}${a.placement ? `[${a.placement}]` : ""}`];
  if (a.centered) out.push("  \\centering");
  if (a.comment) for (const c of a.comment.split("\n")) out.push(`  % ${c}`);
  out.push(`  \\includegraphics${a.options ? `[${a.options}]` : ""}{${a.src}}`);
  if (a.caption !== null && a.caption !== undefined) out.push(`  \\caption{${a.caption}}`);
  if (a.label) out.push(`  \\label{${a.label}}`);
  out.push("\\end{figure}");
  return out.join("\n");
}

export interface TableAttrs {
  colspec: string;
  rows: string[][];
  rules: string[];
  caption: string | null;
  captionTop: boolean;
  label: string | null;
  placement: string;
  centered: boolean;
  comment: string;
}

export function tableTex(a: TableAttrs): string {
  const out = [`\\begin{table}${a.placement ? `[${a.placement}]` : ""}`];
  if (a.centered) out.push("  \\centering");
  if (a.comment) for (const c of a.comment.split("\n")) out.push(`  % ${c}`);
  const cap = a.caption !== null && a.caption !== undefined ? `  \\caption{${a.caption}}` : null;
  if (cap && a.captionTop) out.push(cap);
  out.push(`  \\begin{tabular}{${a.colspec}}`);
  a.rows.forEach((row, i) => {
    if (a.rules[i]) out.push(`    ${a.rules[i]}`);
    out.push(`    ${row.join(" & ")} \\\\`);
  });
  if (a.rules[a.rows.length]) out.push(`    ${a.rules[a.rows.length]}`);
  out.push("  \\end{tabular}");
  if (cap && !a.captionTop) out.push(cap);
  if (a.label) out.push(`  \\label{${a.label}}`);
  out.push("\\end{table}");
  return out.join("\n");
}

const MARK_ORDER = ["bold", "italic", "code"];

export function escapeText(t: string): string {
  return t.replace(/[\\&%$#_{}~^\u00a0]/g, (c) => {
    switch (c) {
      case "\\":
        return "\\textbackslash{}";
      case "~":
        return "\\textasciitilde{}";
      case "^":
        return "\\textasciicircum{}";
      case "\u00a0":
        return "~";
      default:
        return `\\${c}`;
    }
  });
}

function findMark(node: PMNode, type: string): PMMark | undefined {
  return node.marks?.find((m) => m.type === type);
}

function wrapMark(m: PMMark, inner: string): string {
  if (m.type === "bold") return `\\textbf{${inner}}`;
  if (m.type === "code") return `\\texttt{${inner}}`;
  if (m.type === "italic") return `\\${m.attrs?.cmd === "textit" ? "textit" : "emph"}{${inner}}`;
  return inner;
}

export function serializeInline(nodes: PMNode[], open: string[] = []): string {
  let out = "";
  let i = 0;
  while (i < nodes.length) {
    const node = nodes[i] as PMNode;
    const type = MARK_ORDER.find((t) => !open.includes(t) && findMark(node, t));
    if (!type) {
      out += leaf(node);
      i++;
      continue;
    }
    const mark = findMark(node, type) as PMMark;
    let j = i;
    while (j < nodes.length && sameMarks([findMark(nodes[j] as PMNode, type) ?? { type: "" }], [mark])) j++;
    out += wrapMark(mark, serializeInline(nodes.slice(i, j), [...open, type]));
    i = j;
  }
  return out;
}

function leaf(node: PMNode): string {
  const a = node.attrs ?? {};
  switch (node.type) {
    case "text":
      return escapeText(node.text ?? "");
    case "mathInline":
      return a.delim === "paren" ? `\\(${a.latex}\\)` : `$${a.latex}$`;
    case "citation":
      return `\\${a.cmd ?? "cite"}{${a.keys}}`;
    case "rawInline":
      return String(a.latex ?? "");
    case "hardBreak":
      return "\\\\\n";
    default:
      return serializeInline(node.content ?? []);
  }
}

/** Replaces \sym{id}{tex} with \textcolor{#hex}{tex} so KaTeX shows the key colors. */
export function colorSymbols(latex: string, colors: Record<string, string>, grey = "#888780"): string {
  let out = "";
  let i = 0;
  while (i < latex.length) {
    const k = latex.indexOf("\\sym{", i);
    if (k === -1 || isEscaped(latex, k)) {
      out += latex.slice(i);
      break;
    }
    const idEnd = matchGroup(latex, k + 4);
    if (idEnd === -1 || latex[idEnd] !== "{") {
      out += latex.slice(i, k + 5);
      i = k + 5;
      continue;
    }
    const texEnd = matchGroup(latex, idEnd);
    if (texEnd === -1) {
      out += latex.slice(i);
      break;
    }
    const id = latex.slice(k + 5, idEnd - 1);
    const tex = latex.slice(idEnd + 1, texEnd - 1);
    out += `${latex.slice(i, k)}\\textcolor{${colors[id] ?? grey}}{${colorSymbols(tex, colors, grey)}}`;
    i = texEnd;
  }
  return out;
}
