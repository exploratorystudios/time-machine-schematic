import type { JSONContent } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { forwardRef, type ReactNode, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Bold, Italic, RotateCcw, RotateCw } from "@/components/icons";
import { Toolbar, ToolbarButton, ToolbarSeparator } from "@/components/ui/toolbar";
import { Tooltip } from "@/components/ui/tooltip";
import type { TexError } from "./api";
import { errorKey, texExtensions } from "./extensions";
import { escapeText, type FigureAttrs, type PMNode, parseTex, serializeTex, type TexDoc } from "./tex-doc";

export interface RichEditorHandle {
  insertFigure: (attrs: FigureAttrs) => void;
  scrollToLine: (line: number) => void;
}

/** The \title{...} of a preamble, as plain text for the title field. */
export function preambleTitle(preamble: string): string {
  const m = /\\title\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(preamble);
  return (m?.[1] ?? "").replace(/\\([%&#_$])/g, "$1");
}

function setPreambleTitle(preamble: string, title: string): string {
  const t = escapeText(title);
  return /\\title\{/.test(preamble)
    ? preamble.replace(/\\title\{((?:[^{}]|\{[^{}]*\})*)\}/, () => `\\title{${t}}`)
    : preamble.replace(/\\begin\{document\}/, `\\title{${t}}\n\\begin{document}`);
}

/** Top-level block holding a source line of `tex` (errors carry lines of the file as compiled). */
function blockAt(tex: string, line: number): number {
  let best = -1;
  for (const [i, a] of (parseTex(tex).starts ?? []).entries()) if (a <= line) best = i;
  return best;
}

export const RichEditor = forwardRef<
  RichEditorHandle,
  { tex: string; onChange: (tex: string) => void; errors: TexError[]; readOnly?: boolean }
>(function RichEditor({ tex, onChange, errors, readOnly = false }, ref) {
  const parsed = useRef<TexDoc>(parseTex(tex));
  const texNow = useRef(tex);
  texNow.current = tex;
  const [title, setTitle] = useState(() => preambleTitle(parsed.current.preamble));
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const emit = (doc: PMNode) => {
    onChangeRef.current(serializeTex({ ...parsed.current, doc }).text);
  };

  const editor = useEditor({
    extensions: texExtensions,
    content: parsed.current.doc as JSONContent,
    editable: !readOnly,
    immediatelyRender: true,
    editorProps: {
      attributes: {
        class: "tex-rich prose-tex mx-auto max-w-[46rem] px-10 py-8 outline-none",
        spellcheck: "true",
      },
    },
    onUpdate: ({ editor: e }) => emit(e.getJSON() as PMNode),
  });

  useEffect(() => {
    editor?.setEditable(!readOnly);
  }, [editor, readOnly]);

  useEffect(() => {
    if (!editor) return;
    const byBlock = new Map<number, string>();
    for (const e of errors) {
      if (!e.line || e.file !== "main.tex" || e.severity !== "error") continue;
      const b = blockAt(texNow.current, e.line);
      if (b >= 0) byBlock.set(b, [byBlock.get(b), `line ${e.line}: ${e.message}`].filter(Boolean).join("\n"));
    }
    editor.view.dispatch(editor.state.tr.setMeta(errorKey, byBlock));
  }, [editor, errors]);

  useImperativeHandle(ref, () => ({
    insertFigure(attrs) {
      editor?.chain().focus().insertContent({ type: "figure", attrs }).run();
    },
    scrollToLine(line) {
      if (!editor) return;
      const b = blockAt(texNow.current, line);
      if (b < 0) return;
      let pos = 0;
      editor.state.doc.forEach((_n, offset, i) => {
        if (i === b) pos = offset;
      });
      const dom = editor.view.nodeDOM(pos);
      if (dom instanceof HTMLElement) dom.scrollIntoView({ block: "center", behavior: "smooth" });
      editor.chain().setNodeSelection(pos).run();
    },
  }));

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e?.isActive("bold") ?? false,
      italic: e?.isActive("italic") ?? false,
      code: e?.isActive("code") ?? false,
      h1: e?.isActive("heading", { level: 1 }) ?? false,
      h2: e?.isActive("heading", { level: 2 }) ?? false,
      h3: e?.isActive("heading", { level: 3 }) ?? false,
      bullet: e?.isActive("bulletList") ?? false,
      ordered: e?.isActive("orderedList") ?? false,
      canUndo: e?.can().undo() ?? false,
      canRedo: e?.can().redo() ?? false,
    }),
  });

  if (!editor) return null;
  const c = () => editor.chain().focus();
  const btn = (label: string, body: ReactNode, run: () => void, pressed = false, disabled = false) => (
    <Tooltip content={label}>
      <ToolbarButton
        aria-label={label}
        aria-pressed={pressed}
        data-pressed={pressed ? "" : undefined}
        disabled={disabled || readOnly}
        onClick={run}
      >
        {body}
      </ToolbarButton>
    </Tooltip>
  );

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="rich-editor">
      <Toolbar className="mx-3 mt-2 flex-wrap self-start">
        {btn("Undo", <RotateCcw />, () => c().undo().run(), false, !state?.canUndo)}
        {btn("Redo", <RotateCw />, () => c().redo().run(), false, !state?.canRedo)}
        <ToolbarSeparator />
        {btn("Body text", <span className="text-xs">Text</span>, () => c().setParagraph().run())}
        {btn(
          "Section",
          <span className="text-xs font-bold">H1</span>,
          () => c().toggleHeading({ level: 1 }).run(),
          state?.h1,
        )}
        {btn(
          "Subsection",
          <span className="text-xs font-bold">H2</span>,
          () => c().toggleHeading({ level: 2 }).run(),
          state?.h2,
        )}
        {btn(
          "Subsubsection",
          <span className="text-xs font-bold">H3</span>,
          () => c().toggleHeading({ level: 3 }).run(),
          state?.h3,
        )}
        <ToolbarSeparator />
        {btn("Bold", <Bold />, () => c().toggleBold().run(), state?.bold)}
        {btn("Italic", <Italic />, () => c().toggleItalic().run(), state?.italic)}
        {btn(
          "Monospace",
          <span className="font-mono text-xs">tt</span>,
          () => c().toggleCode().run(),
          state?.code,
        )}
        <ToolbarSeparator />
        {btn(
          "Bulleted list",
          <span className="text-xs">• list</span>,
          () => c().toggleBulletList().run(),
          state?.bullet,
        )}
        {btn(
          "Numbered list",
          <span className="text-xs">1. list</span>,
          () => c().toggleOrderedList().run(),
          state?.ordered,
        )}
        <ToolbarSeparator />
        {btn("Inline math", <span className="font-serif text-xs italic">x²</span>, () =>
          c()
            .insertContent({ type: "mathInline", attrs: { latex: "x^2", delim: "dollar" } })
            .run(),
        )}
        {btn("Equation", <span className="font-serif text-xs italic">∑ eq</span>, () =>
          c()
            .insertContent({ type: "mathDisplay", attrs: { env: "equation", latex: "a = b" } })
            .run(),
        )}
        {btn("Table", <span className="text-xs">Table</span>, () =>
          c()
            .insertContent({
              type: "table",
              attrs: {
                colspec: "lr",
                rows: [
                  ["Quantity", "Value"],
                  ["", ""],
                ],
                rules: ["\\hline", "\\hline", "\\hline"],
                caption: "",
                captionTop: true,
                label: null,
                placement: "htbp",
                centered: true,
                comment: "",
              },
            })
            .run(),
        )}
        {btn("Citation", <span className="text-xs">[cite]</span>, () =>
          c()
            .insertContent({ type: "citation", attrs: { cmd: "cite", keys: "key" } })
            .run(),
        )}
        {btn("Raw LaTeX block", <span className="font-mono text-xs">TeX</span>, () =>
          c()
            .insertContent({ type: "rawBlock", attrs: { latex: "% LaTeX here" } })
            .run(),
        )}
      </Toolbar>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {parsed.current.preamble && (
          <input
            aria-label="Paper title"
            value={title}
            disabled={readOnly}
            onChange={(e) => {
              setTitle(e.target.value);
              parsed.current = {
                ...parsed.current,
                preamble: setPreambleTitle(parsed.current.preamble, e.target.value),
              };
              emit(editor.getJSON() as PMNode);
            }}
            placeholder="Title"
            className="mx-auto mt-8 block w-full max-w-[46rem] bg-transparent px-10 text-center font-serif text-3xl font-semibold outline-none"
          />
        )}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
});
