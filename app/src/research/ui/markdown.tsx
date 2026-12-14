import { Link } from "@tanstack/react-router";
import "katex/dist/katex.min.css";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { tmUrl } from "@/tm/runtime";
import "../research.css";

const dir = (p: string) => p.slice(0, p.lastIndexOf("/") + 1);
function resolve(base: string, href: string) {
  const u = new URL(href, `http://x/${dir(base)}`);
  return { path: decodeURIComponent(u.pathname.slice(1)), hash: u.hash };
}

/** One of his .md reports, rendered as written (KaTeX for the $…$ math he uses). */
export function Markdown({ text, path }: { text: string; path: string }) {
  return (
    <div className="tm-md">
      <ReactMarkdown
        remarkPlugins={[[remarkGfm, { singleTilde: false }], remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: "ignore" }]]}
        components={{
          a: ({ href = "", children }) => {
            if (/^(https?:|mailto:)/.test(href))
              return (
                <a href={href} target="_blank" rel="noreferrer">
                  {children}
                </a>
              );
            if (href.startsWith("#")) return <a href={href}>{children}</a>;
            const { path: target, hash } = resolve(path, href);
            if (target.startsWith("research-archive/") && !/\.html?$/.test(target))
              return (
                <Link to="/research/archive" search={{ file: target }} hash={hash.slice(1) || undefined}>
                  {children}
                </Link>
              );
            return (
              <a href={tmUrl(target) + hash} target="_blank" rel="noreferrer">
                {children}
              </a>
            );
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
