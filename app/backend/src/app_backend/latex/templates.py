"""Paper templates. Bodies are written in the canonical form the rich editor serializes to."""

# Mirrors PALETTE and GREY in src/symbols/contract.ts.
PALETTE = ("#1D9E75", "#D85A30", "#378ADD", "#D4537E", "#BA7517", "#639922", "#7F77DD", "#E24B4A")
GREY = "#888780"

_SYMBOL_PREAMBLE = (
    "% Symbol key colors, the same palette the app uses (src/symbols/contract.ts).\n"
    + "".join(f"\\definecolor{{tmpal{i}}}{{HTML}}{{{c[1:]}}}\n" for i, c in enumerate(PALETTE))
    + f"\\definecolor{{tmgrey}}{{HTML}}{{{GREY[1:]}}}\n"
    + "% \\tmsymbol{<symbol id>}{<color>} binds a symbol; \\sym{<symbol id>}{<tex>} colors it.\n"
    "\\newcommand{\\tmsymbol}[2]{\\expandafter\\def\\csname tmsym@#1\\endcsname{#2}}\n"
    "\\newcommand{\\sym}[2]{\\ifcsname tmsym@#1\\endcsname"
    "\\textcolor{\\csname tmsym@#1\\endcsname}{#2}\\else\\textcolor{tmgrey}{#2}\\fi}\n"
    "\\InputIfFileExists{tmsymbols.tex}{}{}\n"
)

_BASE = (
    "\\documentclass[11pt]{{article}}\n"
    "\\usepackage[margin=1in]{{geometry}}\n"
    "\\usepackage{{amsmath,amssymb}}\n"
    "\\usepackage{{graphicx}}\n"
    "\\usepackage{{xcolor}}\n"
    "\\usepackage[colorlinks=true,linkcolor=blue,citecolor=blue]{{hyperref}}\n"
    "{extra}"
    "\n"
    "\\title{{{title}}}\n"
    "\\author{{{author}}}\n"
    "\\date{{\\today}}\n"
    "\n"
    "\\begin{{document}}\n"
    "\n"
    "{body}"
    "\n"
    "\\end{{document}}\n"
)

ARTICLE_BODY = """\\maketitle

\\begin{abstract}
Summarize the question, the method and the result in a few sentences.
\\end{abstract}

\\section{Introduction}

State the problem and why it matters.

\\section{Method}

Describe what was done. Inline math looks like $E = mc^2$, and display math like this:

\\begin{equation}
\\int_0^1 x^2 \\, dx = \\frac{1}{3}
\\end{equation}

\\section{Results}

\\begin{itemize}
  \\item First finding.
  \\item Second finding.
\\end{itemize}

\\section{Conclusion}

What the results mean and what comes next.

\\bibliographystyle{plain}

\\bibliography{refs}
"""

NOTE_BODY = """\\maketitle

\\section*{Question}

What is being checked?

\\section*{Observation}

What was seen, with numbers.

\\section*{Next}

\\begin{enumerate}
  \\item The next step.
\\end{enumerate}
"""

TEMPORAL_BODY = """\\maketitle

\\begin{abstract}
A note in the temporal mechanics framework. Formulas transcribed from the research keep their symbol key colors through \\texttt{\\textbackslash{}sym}.
\\end{abstract}

\\section{Setup}

Quantities computed from Austin's model are marked as computed; measured values are marked as measured. The two are never mixed.

\\section{Model}

Paste formulas from the Research pages here. Each symbol is wrapped as \\texttt{\\textbackslash{}sym\\{id\\}\\{tex\\}} so it keeps its key color, as in this placeholder:

\\begin{equation}
\\sym{x}{x} = \\sym{y}{y}
\\end{equation}

\\section{Plots}

Insert stored plots from the plot library with Insert plot.

\\section{Discussion}

What the model predicts and where it was checked.

\\bibliographystyle{plain}

\\bibliography{refs}
"""

TEMPLATES: dict[str, dict[str, str]] = {
    "article": {"label": "Article", "body": ARTICLE_BODY, "extra": ""},
    "note": {"label": "Research note", "body": NOTE_BODY, "extra": ""},
    "temporal": {"label": "Temporal mechanics", "body": TEMPORAL_BODY, "extra": _SYMBOL_PREAMBLE},
}

REFS_BIB = """% Bibliography for this paper. Cite with \\cite{key}.
@misc{placeholder,
  title = {Placeholder reference},
  author = {Author, A.},
  year = {2026},
}
"""


def escape_text(s: str) -> str:
    out = []
    for ch in s:
        if ch in "&%$#_{}":
            out.append("\\" + ch)
        elif ch == "\\":
            out.append("\\textbackslash{}")
        elif ch == "~":
            out.append("\\textasciitilde{}")
        elif ch == "^":
            out.append("\\textasciicircum{}")
        else:
            out.append(ch)
    return "".join(out)


def render(template: str, title: str, author: str = "", outline: list[str] | None = None) -> str:
    t = TEMPLATES[template]
    body = t["body"]
    if outline:
        parts = ["\\maketitle"] + [f"\\section{{{escape_text(s)}}}\n\n% TODO" for s in outline if s.strip()]
        body = "\n\n".join(parts) + "\n"
    return _BASE.format(extra=t["extra"], title=escape_text(title), author=escape_text(author), body=body)
