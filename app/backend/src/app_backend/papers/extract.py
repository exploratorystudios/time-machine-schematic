import re
from html.parser import HTMLParser
from pathlib import Path

SKIP = {"script", "style", "noscript", "svg", "canvas", "head"}
BLOCK = {
    "p",
    "div",
    "br",
    "li",
    "tr",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "section",
    "article",
    "pre",
    "table",
    "blockquote",
    "figcaption",
    "dd",
    "dt",
}


class _Text(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self.skip = 0
        self.title = ""
        self._in_title = False
        self.meta: dict[str, str] = {}

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "title":
            self._in_title = True
        if tag == "meta" and a.get("name") and a.get("content"):
            self.meta.setdefault(a["name"].lower(), a["content"])
        if tag in SKIP:
            self.skip += 1
        if tag in BLOCK:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        if tag in SKIP and self.skip:
            self.skip -= 1
        if tag in BLOCK:
            self.parts.append("\n")

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        elif not self.skip:
            self.parts.append(data)


def html(text: str) -> tuple[str, str, dict[str, str]]:
    """(title, plain text, meta tags) of an HTML document."""
    p = _Text()
    p.feed(text)
    body = re.sub(r"[ \t\r\f\v]+", " ", "".join(p.parts))
    body = re.sub(r"\n\s*\n+", "\n\n", body).strip()
    return p.title.strip(), body, p.meta


def pdf(path: Path, max_pages: int = 400) -> tuple[str, int]:
    """(text, page count). Pages that fail to extract are skipped."""
    from pypdf import PdfReader

    reader = PdfReader(str(path))
    out = []
    for i, page in enumerate(reader.pages[:max_pages]):
        try:
            out.append(f"\n\n[page {i + 1}]\n" + (page.extract_text() or ""))
        except Exception:  # noqa: BLE001 - a broken page shouldn't lose the rest
            continue
    return "".join(out).strip(), len(reader.pages)


def md_title(text: str) -> str:
    m = re.search(r"^#\s+(.+)$", text, re.M)
    return m.group(1).strip() if m else ""
