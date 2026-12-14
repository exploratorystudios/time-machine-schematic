import { Fragment, type ReactNode } from "react";

// A small markdown subset for agent answers: paragraphs, bullets, headings, **bold**, `code`, $math$.
// Math stays as its LaTeX source in a serif face until the symbol renderer is merged in.

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const rx = /(\$\$[^$]+\$\$|\$[^$\n]+\$|`[^`]+`|\*\*[^*]+\*\*)/g;
  let last = 0;
  for (const m of text.matchAll(rx)) {
    const [tok] = m;
    if (m.index > last) out.push(text.slice(last, m.index));
    if (tok.startsWith("**")) out.push(<strong key={m.index}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("`"))
      out.push(
        <code key={m.index} className="rounded bg-surface-sunken px-1 py-0.5 font-mono text-[0.85em]">
          {tok.slice(1, -1)}
        </code>,
      );
    else
      out.push(
        <span key={m.index} className="font-serif text-accent italic" title="LaTeX">
          {tok.replace(/^\$\$?|\$\$?$/g, "")}
        </span>,
      );
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function RichText({ text }: { text: string }) {
  const blocks = text.trim().split(/\n{2,}/);
  return (
    <div className="flex flex-col gap-3">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        const key = `${i}-${b.slice(0, 16)}`;
        if (lines.every((l) => /^\s*([-*]|\d+\.)\s/.test(l)))
          return (
            <ul key={key} className="ml-5 list-disc space-y-1">
              {lines.map((l) => (
                <li key={l}>{inline(l.replace(/^\s*([-*]|\d+\.)\s/, ""))}</li>
              ))}
            </ul>
          );
        if (lines.length > 1 && lines.every((l) => l.trim().startsWith("|"))) {
          const cells = (l: string) =>
            l
              .trim()
              .replace(/^\||\|$/g, "")
              .split("|")
              .map((c) => c.trim());
          const [head, sep = "", ...rest] = lines;
          const rows = /^[\s|:-]+$/.test(sep) ? rest : [sep, ...rest];
          return (
            <table key={key} className="w-fit border-collapse text-left text-xs">
              <thead>
                <tr>
                  {cells(head ?? "").map((c) => (
                    <th key={c} className="border-b px-2 py-1 font-medium">
                      {inline(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r}>
                    {cells(r).map((c, j) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: columns of a static row
                      <td key={j} className="border-b px-2 py-1">
                        {inline(c)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        }
        const h = b.match(/^(#{1,4})\s+(.*)$/);
        if (h && lines.length === 1)
          return (
            <h3 key={key} className="font-semibold">
              {inline(h[2] ?? "")}
            </h3>
          );
        return (
          <p key={key}>
            {lines.map((l, j) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: lines of one static block, never reordered
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
