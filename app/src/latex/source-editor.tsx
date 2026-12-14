import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import { stex } from "@codemirror/legacy-modes/mode/stex";
import { type Diagnostic, lintGutter, setDiagnostics } from "@codemirror/lint";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { TexError } from "./api";

export interface SourceEditorHandle {
  goToLine: (line: number) => void;
  insertAtCursor: (text: string) => void;
}

const texHighlight = HighlightStyle.define([
  { tag: t.keyword, color: "#378ADD" },
  { tag: t.tagName, color: "#378ADD" },
  { tag: t.atom, color: "#7F77DD" },
  { tag: t.bracket, color: "#BA7517" },
  { tag: t.comment, color: "#888780", fontStyle: "italic" },
  { tag: t.keyword, color: "#378ADD" },
  { tag: t.string, color: "#1D9E75" },
  { tag: t.number, color: "#D85A30" },
  { tag: t.variableName, color: "#D4537E" },
]);

const theme = EditorView.theme({
  "&": { height: "100%", fontSize: "13px", backgroundColor: "transparent" },
  ".cm-scroller": { fontFamily: "var(--font-mono, ui-monospace, monospace)", lineHeight: "1.6" },
  ".cm-gutters": { backgroundColor: "transparent", border: "none", color: "var(--ink-muted, #888)" },
  ".cm-activeLine": { backgroundColor: "color-mix(in oklch, currentColor 5%, transparent)" },
  ".cm-content": { caretColor: "currentColor" },
});

export const SourceEditor = forwardRef<
  SourceEditorHandle,
  { value: string; onChange: (v: string) => void; errors: TexError[]; readOnly?: boolean }
>(function SourceEditor({ value, onChange, errors, readOnly = false }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // biome-ignore lint/correctness/useExhaustiveDependencies: the view is created once; value syncs below
  useEffect(() => {
    if (!host.current) return;
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          history(),
          highlightActiveLine(),
          bracketMatching(),
          highlightSelectionMatches(),
          lintGutter(),
          StreamLanguage.define(stex),
          syntaxHighlighting(texHighlight),
          EditorView.lineWrapping,
          keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
          theme,
          EditorState.readOnly.of(readOnly),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) onChangeRef.current(u.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = v;
    return () => v.destroy();
  }, []);

  // Outside changes (Claude's edits, a reload) replace the doc without resetting the cursor.
  useEffect(() => {
    const v = view.current;
    if (!v || v.state.doc.toString() === value) return;
    v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const diags: Diagnostic[] = errors
      .filter((e) => e.line && e.file === "main.tex" && e.line <= v.state.doc.lines)
      .map((e) => {
        const line = v.state.doc.line(e.line as number);
        return { from: line.from, to: line.to, severity: e.severity, message: e.message };
      });
    v.dispatch(setDiagnostics(v.state, diags));
  }, [errors]);

  useImperativeHandle(ref, () => ({
    goToLine(n: number) {
      const v = view.current;
      if (!v) return;
      const line = v.state.doc.line(Math.min(Math.max(1, n), v.state.doc.lines));
      v.dispatch({ selection: EditorSelection.cursor(line.from), scrollIntoView: true });
      v.focus();
    },
    insertAtCursor(text: string) {
      const v = view.current;
      if (!v) return;
      const at = v.state.selection.main.head;
      const line = v.state.doc.lineAt(at);
      const insert = `\n${text}\n`;
      v.dispatch({
        changes: { from: line.to, insert },
        selection: EditorSelection.cursor(line.to + insert.length),
      });
    },
  }));

  return <div ref={host} className="h-full min-h-0 overflow-hidden" data-testid="source-editor" />;
});
