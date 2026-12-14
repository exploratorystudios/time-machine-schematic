// TipTap nodes for the LaTeX subset. Atom nodes (math, figures, tables, raw LaTeX) edit their
// attributes in place; the document JSON they produce is what tex-doc.ts serializes.
import { Extension, mergeAttributes, Node } from "@tiptap/core";
import Heading from "@tiptap/extension-heading";
import Italic from "@tiptap/extension-italic";
import { ListItem } from "@tiptap/extension-list";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { NodeViewContent, type NodeViewProps, NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { renderMath, TexMath, usePaper } from "./math";
import { PdfThumb } from "./pdf-view";
import type { TableAttrs } from "./tex-doc";

const chip =
  "inline-flex items-center rounded-sm border border-dashed px-1 font-mono text-[0.8em] text-ink-muted align-baseline";

function useEditing(selected: boolean) {
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!selected) setEditing(false);
  }, [selected]);
  return [editing, setEditing] as const;
}

function stopKeys(e: KeyboardEvent, done: () => void, multiline = false) {
  e.stopPropagation();
  if (e.key === "Escape" || (e.key === "Enter" && (!multiline || e.metaKey || e.ctrlKey))) {
    e.preventDefault();
    done();
  }
}

function AutoArea({
  value,
  onChange,
  onDone,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  onDone: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <textarea
      ref={ref}
      value={value}
      spellCheck={false}
      rows={Math.max(1, value.split("\n").length)}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => stopKeys(e, onDone, true)}
      onBlur={onDone}
      className={cn(
        "w-full resize-none rounded-sm border bg-surface-sunken p-2 font-mono text-xs text-ink outline-none focus:border-accent",
        className,
      )}
    />
  );
}

// -- inline math -------------------------------------------------------------------------------

function MathInlineView({ node, updateAttributes, selected }: NodeViewProps) {
  const [editing, setEditing] = useEditing(selected);
  const [draft, setDraft] = useState(String(node.attrs.latex));
  const commit = () => {
    updateAttributes({ latex: draft });
    setEditing(false);
  };
  return (
    <NodeViewWrapper as="span" className={cn("tex-math-inline", selected && "ring-1 ring-accent rounded-sm")}>
      {editing ? (
        <input
          // biome-ignore lint/a11y/noAutofocus: the user just clicked to edit
          autoFocus
          value={draft}
          spellCheck={false}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => stopKeys(e, commit)}
          onBlur={commit}
          className="rounded-sm border bg-surface-sunken px-1 font-mono text-xs outline-none"
          style={{ width: `${Math.max(4, draft.length + 1)}ch` }}
        />
      ) : (
        <button
          type="button"
          className="cursor-pointer"
          title="Click to edit LaTeX"
          onClick={() => {
            setDraft(String(node.attrs.latex));
            setEditing(true);
          }}
        >
          <TexMath latex={String(node.attrs.latex)} />
        </button>
      )}
    </NodeViewWrapper>
  );
}

export const MathInline = Node.create({
  name: "mathInline",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({ latex: { default: "x" }, delim: { default: "dollar" } }),
  parseHTML: () => [{ tag: "span[data-math-inline]" }],
  renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes, { "data-math-inline": "" })],
  addNodeView: () => ReactNodeViewRenderer(MathInlineView),
});

// -- display math ------------------------------------------------------------------------------

const DISPLAY_ENVS = ["equation", "equation*", "align", "align*", "gather*", "\\["];

function MathDisplayView({ node, updateAttributes, selected }: NodeViewProps) {
  const [editing, setEditing] = useEditing(selected);
  const env = String(node.attrs.env);
  const latex = String(node.attrs.latex);
  const [draft, setDraft] = useState(latex);
  return (
    <NodeViewWrapper className={cn("tex-block my-3 rounded-item", selected && "ring-1 ring-accent")}>
      <div className="flex items-start gap-2">
        <button
          type="button"
          className="min-w-0 flex-1 cursor-pointer overflow-x-auto py-1 text-center"
          title="Click to edit LaTeX"
          onClick={() => {
            setDraft(latex);
            setEditing(true);
          }}
        >
          <TexMath latex={latex} display env={env} />
        </button>
        {env.startsWith("equation") || env.startsWith("align") ? (
          <span className="pt-2 font-mono text-[10px] text-ink-muted">{env}</span>
        ) : null}
      </div>
      {editing && (
        <div className="flex gap-2 px-2 pb-2" contentEditable={false}>
          <select
            value={env}
            onChange={(e) => updateAttributes({ env: e.target.value })}
            className="h-7 rounded-sm border bg-surface-raised px-1 text-xs"
          >
            {[...new Set([env, ...DISPLAY_ENVS])].map((e) => (
              <option key={e} value={e}>
                {e === "\\[" ? "unnumbered \\[ \\]" : e}
              </option>
            ))}
          </select>
          <AutoArea
            value={draft}
            onChange={(v) => {
              setDraft(v);
              updateAttributes({ latex: v });
            }}
            onDone={() => setEditing(false)}
          />
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const MathDisplay = Node.create({
  name: "mathDisplay",
  group: "block",
  atom: true,
  addAttributes: () => ({ env: { default: "equation" }, latex: { default: "" } }),
  parseHTML: () => [{ tag: "div[data-math-display]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-math-display": "" })],
  addNodeView: () => ReactNodeViewRenderer(MathDisplayView),
});

// -- figure ------------------------------------------------------------------------------------

function FigureView({ node, updateAttributes, selected }: NodeViewProps) {
  const { figureUrl, reexport, figureVersion } = usePaper();
  const a = node.attrs;
  const src = String(a.src);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const plotId = /^plot: ([^|]+?)\s*(\||$)/.exec(String(a.comment ?? ""))?.[1];
  // biome-ignore lint/correctness/useExhaustiveDependencies: figureVersion forces a reload after re-export
  useEffect(() => {
    let live = true;
    void figureUrl(src).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [src, figureUrl, figureVersion]);
  const isPdf = src.toLowerCase().endsWith(".pdf");
  return (
    <NodeViewWrapper
      className={cn("tex-block my-4 rounded-item border p-3", selected && "ring-1 ring-accent")}
    >
      <figure className="flex flex-col items-center gap-2" contentEditable={false}>
        {url ? (
          isPdf ? (
            <PdfThumb url={url} width={420} />
          ) : (
            <img src={url} alt={String(a.caption ?? src)} className="max-h-80 max-w-full" />
          )
        ) : (
          <div className="flex h-32 w-full items-center justify-center rounded-sm bg-surface-sunken text-xs text-ink-muted">
            {src}
          </div>
        )}
        <figcaption className="flex w-full items-center gap-2 text-sm">
          <span className="shrink-0 font-medium">Figure:</span>
          <input
            value={String(a.caption ?? "")}
            placeholder="Caption (LaTeX allowed)"
            onChange={(e) => updateAttributes({ caption: e.target.value })}
            onKeyDown={(e) => e.stopPropagation()}
            className="min-w-0 flex-1 rounded-sm border-transparent bg-transparent px-1 outline-none hover:bg-surface-sunken focus:bg-surface-sunken"
          />
        </figcaption>
        <div className="flex w-full items-center gap-2 font-mono text-[10px] text-ink-muted">
          <span className="truncate" title={String(a.comment ?? "")}>
            {src}
            {a.label ? ` · ${a.label}` : ""}
            {a.comment ? ` · ${a.comment}` : ""}
          </span>
          {plotId && reexport && (
            <button
              type="button"
              disabled={busy}
              className="ml-auto shrink-0 rounded-sm border px-1.5 py-0.5 hover:bg-surface-sunken"
              onClick={async () => {
                setBusy(true);
                try {
                  await reexport(plotId, src);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Exporting…" : "Re-export"}
            </button>
          )}
        </div>
      </figure>
    </NodeViewWrapper>
  );
}

export const Figure = Node.create({
  name: "figure",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({
    src: { default: "" },
    options: { default: "width=0.85\\linewidth" },
    caption: { default: "" },
    label: { default: null },
    placement: { default: "htbp" },
    centered: { default: true },
    comment: { default: "" },
  }),
  parseHTML: () => [{ tag: "div[data-figure]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-figure": "" })],
  addNodeView: () => ReactNodeViewRenderer(FigureView),
});

// -- table -------------------------------------------------------------------------------------

function TableView({ node, updateAttributes, selected }: NodeViewProps) {
  const a = node.attrs as unknown as TableAttrs;
  const { symbols } = usePaper();
  const [edit, setEdit] = useState<[number, number] | null>(null);
  const setRows = (rows: string[][], rules = a.rules) => updateAttributes({ rows, rules });
  const cols = Math.max(...a.rows.map((r) => r.length));
  const cell = (r: number, c: number, v: string) =>
    setRows(a.rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)));
  return (
    <NodeViewWrapper
      className={cn("tex-block my-4 rounded-item border p-3", selected && "ring-1 ring-accent")}
    >
      <div contentEditable={false} className="flex flex-col items-center gap-2">
        {a.captionTop && <TableCaption a={a} update={updateAttributes} />}
        <table className="border-collapse text-sm">
          <tbody>
            {a.rows.map((row, r) => (
              <tr
                // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity beyond position
                key={r}
                className={cn(
                  a.rules[r] && "border-t",
                  r === a.rows.length - 1 && a.rules[r + 1] && "border-b",
                )}
              >
                {Array.from({ length: cols }, (_, c) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: cells have no identity beyond position
                  <td key={c} className="min-w-16 px-2 py-1 text-center">
                    {edit?.[0] === r && edit?.[1] === c ? (
                      <input
                        // biome-ignore lint/a11y/noAutofocus: the user just clicked the cell
                        autoFocus
                        value={row[c] ?? ""}
                        onChange={(e) => cell(r, c, e.target.value)}
                        onKeyDown={(e) => stopKeys(e, () => setEdit(null))}
                        onBlur={() => setEdit(null)}
                        className="w-full min-w-16 rounded-sm border bg-surface-sunken px-1 font-mono text-xs outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        className="min-h-5 w-full cursor-text"
                        onClick={() => setEdit([r, c])}
                      >
                        <span
                          // biome-ignore lint/security/noDangerouslySetInnerHtml: KaTeX output, trust off
                          dangerouslySetInnerHTML={{ __html: cellHtml(row[c] ?? "", symbols) }}
                        />
                      </button>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!a.captionTop && <TableCaption a={a} update={updateAttributes} />}
        <div className="flex gap-1 text-[10px] text-ink-muted">
          <button
            type="button"
            className="rounded-sm border px-1.5"
            onClick={() =>
              setRows([...a.rows, Array(cols).fill("")], [...a.rules.slice(0, -1), "", a.rules.at(-1) ?? ""])
            }
          >
            + row
          </button>
          <button
            type="button"
            className="rounded-sm border px-1.5"
            onClick={() => {
              updateAttributes({ colspec: `${a.colspec}c` });
              setRows(a.rows.map((r) => [...r, ""]));
            }}
          >
            + column
          </button>
          {a.rows.length > 1 && (
            <button
              type="button"
              className="rounded-sm border px-1.5"
              onClick={() => setRows(a.rows.slice(0, -1), [...a.rules.slice(0, -2), a.rules.at(-1) ?? ""])}
            >
              − row
            </button>
          )}
          <span className="font-mono">{`{${a.colspec}}`}</span>
        </div>
      </div>
    </NodeViewWrapper>
  );
}

function cellHtml(src: string, symbols: Record<string, string>): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/\\([%&#_$])/g, "$1");
  return (
    src
      .split(/(\$[^$]*\$)/)
      .map((part) =>
        part.startsWith("$") && part.endsWith("$") && part.length > 1
          ? renderMath(part.slice(1, -1), false, symbols)
          : esc(part),
      )
      .join("") || "&nbsp;"
  );
}

function TableCaption({ a, update }: { a: TableAttrs; update: (x: Record<string, unknown>) => void }) {
  return (
    <div className="flex w-full items-center gap-2 text-sm">
      <span className="shrink-0 font-medium">Table:</span>
      <input
        value={a.caption ?? ""}
        placeholder="Caption"
        onChange={(e) => update({ caption: e.target.value })}
        onKeyDown={(e) => e.stopPropagation()}
        className="min-w-0 flex-1 bg-transparent px-1 outline-none hover:bg-surface-sunken focus:bg-surface-sunken"
      />
    </div>
  );
}

export const Table = Node.create({
  name: "table",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({
    colspec: { default: "ll" },
    rows: { default: [["", ""]] },
    rules: { default: ["\\hline", "\\hline"] },
    caption: { default: "" },
    captionTop: { default: true },
    label: { default: null },
    placement: { default: "htbp" },
    centered: { default: true },
    comment: { default: "" },
  }),
  parseHTML: () => [{ tag: "div[data-table]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-table": "" })],
  addNodeView: () => ReactNodeViewRenderer(TableView),
});

// -- raw LaTeX, citations, environments --------------------------------------------------------

function RawBlockView({ node, updateAttributes, selected }: NodeViewProps) {
  const [editing, setEditing] = useEditing(selected);
  const latex = String(node.attrs.latex);
  const short = /^\\(maketitle|bibliography|bibliographystyle|tableofcontents|newpage|clearpage)\b/.test(
    latex,
  );
  return (
    <NodeViewWrapper
      className={cn("tex-block my-2 rounded-item border border-dashed", selected && "ring-1 ring-accent")}
      contentEditable={false}
    >
      {editing ? (
        <AutoArea
          value={latex}
          onChange={(v) => updateAttributes({ latex: v })}
          onDone={() => setEditing(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          title="LaTeX the visual editor doesn't model. Click to edit it directly."
          className="flex w-full items-start gap-2 px-2 py-1 text-left"
        >
          <span className="shrink-0 rounded-sm bg-surface-sunken px-1 font-mono text-[10px] text-ink-muted">
            {short ? "cmd" : "LaTeX"}
          </span>
          <pre className="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap font-mono text-xs text-ink-muted">
            {latex}
          </pre>
        </button>
      )}
    </NodeViewWrapper>
  );
}

export const RawBlock = Node.create({
  name: "rawBlock",
  group: "block",
  atom: true,
  addAttributes: () => ({ latex: { default: "" } }),
  parseHTML: () => [{ tag: "div[data-raw-block]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-raw-block": "" })],
  addNodeView: () => ReactNodeViewRenderer(RawBlockView),
});

function InlineChipView({ node, updateAttributes, selected }: NodeViewProps) {
  const [editing, setEditing] = useEditing(selected);
  const isCite = node.type.name === "citation";
  const value = isCite ? String(node.attrs.keys) : String(node.attrs.latex);
  const set = (v: string) => updateAttributes(isCite ? { keys: v } : { latex: v });
  return (
    <NodeViewWrapper as="span">
      {editing ? (
        <input
          // biome-ignore lint/a11y/noAutofocus: the user just clicked to edit
          autoFocus
          value={value}
          spellCheck={false}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => stopKeys(e, () => setEditing(false))}
          onBlur={() => setEditing(false)}
          className="rounded-sm border bg-surface-sunken px-1 font-mono text-xs outline-none"
          style={{ width: `${Math.max(4, value.length + 1)}ch` }}
        />
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className={cn(chip, isCite && "border-solid text-accent", selected && "ring-1 ring-accent")}
          title={isCite ? `\\${node.attrs.cmd}{${value}}` : "Raw LaTeX, click to edit"}
        >
          {isCite ? `[${value}]` : value.replace(/\n$/, "")}
        </button>
      )}
    </NodeViewWrapper>
  );
}

export const RawInline = Node.create({
  name: "rawInline",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes: () => ({ latex: { default: "" } }),
  parseHTML: () => [{ tag: "span[data-raw-inline]" }],
  renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes, { "data-raw-inline": "" })],
  addNodeView: () => ReactNodeViewRenderer(InlineChipView),
});

export const Citation = Node.create({
  name: "citation",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes: () => ({ cmd: { default: "cite" }, keys: { default: "" } }),
  parseHTML: () => [{ tag: "span[data-cite]" }],
  renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes, { "data-cite": "" })],
  addNodeView: () => ReactNodeViewRenderer(InlineChipView),
});

function EnvBlockView({ node }: NodeViewProps) {
  const env = String(node.attrs.env);
  return (
    <NodeViewWrapper
      className={cn("my-3 rounded-item", env === "abstract" ? "mx-8 text-sm" : "border-l-2 pl-4")}
    >
      <div
        contentEditable={false}
        className="mb-1 text-center text-xs font-semibold tracking-wide text-ink-muted uppercase"
      >
        {env}
      </div>
      <NodeViewContent />
    </NodeViewWrapper>
  );
}

export const EnvBlock = Node.create({
  name: "envBlock",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes: () => ({ env: { default: "quote" } }),
  parseHTML: () => [{ tag: "div[data-env]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-env": "" }), 0],
  addNodeView: () => ReactNodeViewRenderer(EnvBlockView),
});

// -- marks and headings with the extra attributes LaTeX needs ---------------------------------

const TexItalic = Italic.extend({
  addAttributes: () => ({ cmd: { default: "emph", rendered: false } }),
});

const TexHeading = Heading.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      starred: { default: false, rendered: false },
      label: { default: null, rendered: false },
    };
  },
}).configure({ levels: [1, 2, 3] });

const TexListItem = ListItem.extend({ content: "block+" });

// -- compile errors as block decorations -------------------------------------------------------

export const errorKey = new PluginKey<DecorationSet>("tex-errors");

/** Set with tr.setMeta(errorKey, Map<blockIndex, message>). */
const ErrorBlocks = Extension.create({
  name: "texErrors",
  addProseMirrorPlugins: () => [
    new Plugin<DecorationSet>({
      key: errorKey,
      state: {
        init: () => DecorationSet.empty,
        apply(tr, old) {
          const meta = tr.getMeta(errorKey) as Map<number, string> | undefined;
          if (!meta) return old.map(tr.mapping, tr.doc);
          const decos: Decoration[] = [];
          let idx = 0;
          tr.doc.forEach((node, offset) => {
            const msg = meta.get(idx);
            if (msg)
              decos.push(Decoration.node(offset, offset + node.nodeSize, { class: "tex-error", title: msg }));
            idx++;
          });
          return DecorationSet.create(tr.doc, decos);
        },
      },
      props: { decorations: (state) => errorKey.getState(state) },
    }),
  ],
});

export const texExtensions = [
  StarterKit.configure({
    heading: false,
    italic: false,
    listItem: false,
    codeBlock: false,
    blockquote: false,
    horizontalRule: false,
    strike: false,
    underline: false,
    link: false,
  }),
  TexHeading,
  TexItalic,
  TexListItem,
  MathInline,
  MathDisplay,
  Figure,
  Table,
  RawBlock,
  RawInline,
  Citation,
  EnvBlock,
  ErrorBlocks,
];
