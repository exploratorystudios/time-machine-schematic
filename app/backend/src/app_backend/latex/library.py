"""Papers on disk: one folder per paper with main.tex, refs.bib, figures/ and meta.json.

Deleting moves the folder to trash/ so it can be restored. Every change to main.tex records a
history entry with a unified diff and who made it ("user" or "claude").
"""

import difflib
import hashlib
import json
import os
import re
import shutil
import sys
import time
import uuid
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

from . import templates

Actor = Literal["user", "claude"]
# Autosaves from the same actor inside this window fold into one history entry.
COALESCE_SECONDS = 300
MAX_HISTORY = 200
FIGURE_EXTS = {".pdf", ".png", ".jpg", ".jpeg", ".svg", ".eps"}


def default_data_dir() -> Path:
    if env := os.environ.get("TML_DATA_DIR"):
        return Path(env)
    home = Path.home()
    if sys.platform == "darwin":
        return home / "Library" / "Application Support" / "time-machine-lab"
    if os.name == "nt":
        return Path(os.environ.get("APPDATA", home)) / "time-machine-lab"
    return Path(os.environ.get("XDG_DATA_HOME", home / ".local" / "share")) / "time-machine-lab"


class PaperError(Exception):
    def __init__(self, message: str, code: int = 400) -> None:
        super().__init__(message)
        self.code = code


class HistoryEntry(BaseModel):
    id: str
    at: float
    by: Actor
    action: str
    summary: str = ""
    diff: str = ""
    # Claude's edits wait for review in the UI: pending -> accepted | rejected.
    review: Literal["none", "pending", "accepted", "rejected"] = "none"


class Paper(BaseModel):
    id: str
    title: str
    template: str
    created_by: Actor
    created_at: float
    updated_at: float
    symbols: dict[str, str] = Field(default_factory=dict)
    history: list[HistoryEntry] = Field(default_factory=list)


def sha(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()[:16]


def unified(before: str, after: str, name: str = "main.tex") -> str:
    return "".join(
        difflib.unified_diff(
            before.splitlines(keepends=True),
            after.splitlines(keepends=True),
            fromfile=f"a/{name}",
            tofile=f"b/{name}",
        )
    )


def _slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:40] or "paper"


def safe_name(name: str) -> str:
    base = Path(name).name
    stem, ext = os.path.splitext(base)
    stem = re.sub(r"[^A-Za-z0-9._-]+", "-", stem).strip("-.") or "figure"
    return stem + ext.lower()


class PaperLibrary:
    def __init__(self, root: Path | None = None) -> None:
        self.root = (root or default_data_dir()) / "papers"
        self.trash = self.root.parent / "papers-trash"
        self.root.mkdir(parents=True, exist_ok=True)

    # -- paths and records --------------------------------------------------------------------

    def dir(self, pid: str) -> Path:
        if not re.fullmatch(r"[a-z0-9-]{1,80}", pid):
            raise PaperError("Bad paper id")
        d = self.root / pid
        if not (d / "meta.json").exists():
            raise PaperError(f"No paper {pid}", 404)
        return d

    def get(self, pid: str) -> Paper:
        return Paper.model_validate_json((self.dir(pid) / "meta.json").read_text())

    def _write_meta(self, paper: Paper) -> None:
        paper.history = paper.history[-MAX_HISTORY:]
        path = self.root / paper.id / "meta.json"
        tmp = path.with_suffix(".tmp")
        tmp.write_text(paper.model_dump_json(indent=2))
        tmp.replace(path)

    def all(self) -> list[Paper]:
        out = []
        for meta in self.root.glob("*/meta.json"):
            try:
                out.append(Paper.model_validate_json(meta.read_text()))
            except ValueError:
                continue
        return sorted(out, key=lambda p: p.updated_at, reverse=True)

    def summary(self, paper: Paper) -> dict:
        d = self.root / paper.id
        return {
            **paper.model_dump(exclude={"history"}),
            "has_pdf": (d / "build" / "main.pdf").exists(),
            "figures": self.figures(paper.id),
            "pending_reviews": sum(1 for h in paper.history if h.review == "pending"),
        }

    # -- lifecycle ----------------------------------------------------------------------------

    def create(
        self,
        title: str,
        template: str = "article",
        created_by: Actor = "user",
        outline: list[str] | None = None,
        author: str = "",
    ) -> Paper:
        if template not in templates.TEMPLATES:
            raise PaperError(f"Unknown template {template!r}; one of {sorted(templates.TEMPLATES)}")
        title = title.strip() or "Untitled paper"
        pid = f"{_slug(title)}-{uuid.uuid4().hex[:6]}"
        d = self.root / pid
        (d / "figures").mkdir(parents=True)
        (d / "main.tex").write_text(templates.render(template, title, author, outline))
        (d / "refs.bib").write_text(templates.REFS_BIB)
        now = time.time()
        paper = Paper(
            id=pid, title=title, template=template, created_by=created_by, created_at=now, updated_at=now
        )
        paper.history.append(self._entry(created_by, "create", f"Created from the {template} template"))
        self._write_meta(paper)
        return paper

    def duplicate(self, pid: str, title: str | None = None) -> Paper:
        src = self.get(pid)
        new_title = (title or f"{src.title} (copy)").strip()
        new_id = f"{_slug(new_title)}-{uuid.uuid4().hex[:6]}"
        shutil.copytree(self.dir(pid), self.root / new_id, ignore=shutil.ignore_patterns("build"))
        now = time.time()
        paper = src.model_copy(
            update={"id": new_id, "title": new_title, "created_at": now, "updated_at": now, "history": []}
        )
        paper.history.append(self._entry("user", "duplicate", f"Duplicated from {src.title}"))
        self._write_meta(paper)
        return paper

    def rename(self, pid: str, title: str) -> Paper:
        paper = self.get(pid)
        old, paper.title = paper.title, title.strip() or paper.title
        paper.updated_at = time.time()
        paper.history.append(self._entry("user", "rename", f"{old} -> {paper.title}"))
        self._write_meta(paper)
        return paper

    def delete(self, pid: str) -> None:
        d = self.dir(pid)
        self.trash.mkdir(parents=True, exist_ok=True)
        dest = self.trash / pid
        if dest.exists():
            shutil.rmtree(dest)
        shutil.move(str(d), dest)

    def list_trash(self) -> list[Paper]:
        if not self.trash.exists():
            return []
        return [Paper.model_validate_json(m.read_text()) for m in self.trash.glob("*/meta.json")]

    def restore(self, pid: str) -> Paper:
        src = self.trash / pid
        if not (src / "meta.json").exists() or not re.fullmatch(r"[a-z0-9-]{1,80}", pid):
            raise PaperError(f"No paper {pid} in trash", 404)
        if (self.root / pid).exists():
            raise PaperError("A paper with that id already exists", 409)
        shutil.move(str(src), self.root / pid)
        return self.get(pid)

    # -- source -------------------------------------------------------------------------------

    def read(self, pid: str, name: str = "main.tex") -> str:
        if name not in {"main.tex", "refs.bib"}:
            raise PaperError("Only main.tex and refs.bib are editable")
        return (self.dir(pid) / name).read_text()

    def write(
        self,
        pid: str,
        text: str,
        by: Actor = "user",
        base_rev: str | None = None,
        name: str = "main.tex",
        action: str = "edit",
        summary: str = "",
        review: bool = False,
    ) -> tuple[Paper, HistoryEntry | None]:
        """Writes a source file. `base_rev` guards against overwriting someone else's change."""
        before = self.read(pid, name)
        if base_rev is not None and base_rev != sha(before):
            raise PaperError("The paper changed since you loaded it", 409)
        paper = self.get(pid)
        if before == text:
            return paper, None
        (self.dir(pid) / name).write_text(text)
        diff = unified(before, text, name)
        now = time.time()
        last = paper.history[-1] if paper.history else None
        entry: HistoryEntry | None
        if (
            not review
            and last is not None
            and last.by == by
            and last.action == "autosave"
            and action == "autosave"
            and now - last.at < COALESCE_SECONDS
        ):
            # Fold into the open autosave entry: keep its original "before" by re-diffing.
            entry = last
            first_before = _reverse_apply(last.diff, before)
            entry.diff = unified(first_before, text, name) if first_before is not None else diff
            entry.at = now
        else:
            entry = self._entry(by, action, summary, diff, "pending" if review else "none")
            paper.history.append(entry)
        if review:
            self._snapshot(pid, entry.id, before, text)
        paper.updated_at = now
        self._write_meta(paper)
        return paper, entry

    def edit(
        self,
        pid: str,
        by: Actor,
        search: str | None = None,
        replace: str = "",
        section: str | None = None,
        count: int = 1,
        summary: str = "",
    ) -> HistoryEntry:
        """Search/replace or whole-section replace on main.tex."""
        text = self.read(pid)
        if section is not None:
            new = replace_section(text, section, replace)
        elif search:
            n = text.count(search)
            if n == 0:
                raise PaperError("search text not found in main.tex")
            if count == 1 and n > 1:
                raise PaperError(f"search text matches {n} places; add context so it is unique")
            new = text.replace(search, replace, -1 if count <= 0 else count)
        else:
            raise PaperError("give either search or section")
        _, entry = self.write(pid, new, by=by, action="edit", summary=summary, review=by == "claude")
        if entry is None:
            raise PaperError("edit made no change")
        return entry

    # -- review of Claude's edits -------------------------------------------------------------

    def _snapshot(self, pid: str, eid: str, before: str, after: str) -> None:
        d = self.dir(pid) / ".history"
        d.mkdir(exist_ok=True)
        (d / f"{eid}.json").write_text(json.dumps({"before": before, "after": after}))

    def review(self, pid: str, eid: str, accept: bool) -> Paper:
        paper = self.get(pid)
        entry = next((h for h in paper.history if h.id == eid), None)
        if entry is None or entry.review != "pending":
            raise PaperError("No pending edit with that id", 404)
        if not accept:
            snap = json.loads((self.dir(pid) / ".history" / f"{eid}.json").read_text())
            current = self.read(pid)
            if current == snap["after"]:
                restored = snap["before"]
            else:
                restored = _reverse_apply(entry.diff, current)
                if restored is None:
                    raise PaperError("The paper changed after this edit; it can't be undone cleanly", 409)
            self.write(pid, restored, by="user", action="reject", summary=f"Rejected Claude edit {eid}")
            paper = self.get(pid)
            entry = next(h for h in paper.history if h.id == eid)
        entry.review = "accepted" if accept else "rejected"
        self._write_meta(paper)
        return paper

    def review_snapshot(self, pid: str, eid: str) -> dict:
        path = self.dir(pid) / ".history" / f"{eid}.json"
        if not path.exists():
            raise PaperError("No snapshot for that edit", 404)
        return json.loads(path.read_text())

    # -- figures and symbols ------------------------------------------------------------------

    def figures(self, pid: str) -> list[str]:
        d = self.dir(pid) / "figures"
        return sorted(p.name for p in d.iterdir() if p.suffix.lower() in FIGURE_EXTS) if d.exists() else []

    def add_figure(self, pid: str, name: str, data: bytes) -> str:
        name = safe_name(name)
        if Path(name).suffix.lower() not in FIGURE_EXTS:
            raise PaperError(f"Figures must be one of {sorted(FIGURE_EXTS)}")
        (self.dir(pid) / "figures" / name).write_bytes(data)
        paper = self.get(pid)
        paper.updated_at = time.time()
        self._write_meta(paper)
        return f"figures/{name}"

    def figure_path(self, pid: str, name: str) -> Path:
        path = self.dir(pid) / "figures" / safe_name(name)
        if not path.exists():
            raise PaperError("No such figure", 404)
        return path

    # Plots exported by the UI so the agent can insert them by id (the plot store lives in the webview).
    @property
    def exports(self) -> Path:
        d = self.root.parent / "plot-exports"
        d.mkdir(parents=True, exist_ok=True)
        return d

    def put_plot_export(self, plot_id: str, meta: dict, files: dict[str, bytes]) -> dict:
        if not re.fullmatch(r"[A-Za-z0-9._-]{1,120}", plot_id):
            raise PaperError("Bad plot id")
        for ext, data in files.items():
            if ext not in {"pdf", "png"}:
                raise PaperError("Plot exports are pdf or png")
            (self.exports / f"{plot_id}.{ext}").write_bytes(data)
        info = {"id": plot_id, **meta, "exported_at": time.time(), "formats": sorted(files)}
        (self.exports / f"{plot_id}.json").write_text(json.dumps(info))
        return info

    def plot_exports(self) -> list[dict]:
        return [json.loads(p.read_text()) for p in sorted(self.exports.glob("*.json"))]

    def insert_figure(
        self,
        pid: str,
        plot_id: str,
        by: Actor = "claude",
        caption: str | None = None,
        after_section: str | None = None,
        width: str = "0.85\\linewidth",
    ) -> tuple[str, HistoryEntry]:
        info_path = self.exports / f"{plot_id}.json"
        if not info_path.exists():
            have = [e["id"] for e in self.plot_exports()]
            raise PaperError(
                f"Plot {plot_id!r} has not been exported to the paper library. Exported: {have}", 404
            )
        info = json.loads(info_path.read_text())
        ext = "pdf" if "pdf" in info["formats"] else "png"
        name = safe_name(f"plot-{plot_id}.{ext}")
        shutil.copyfile(self.exports / f"{plot_id}.{ext}", self.dir(pid) / "figures" / name)
        block = figure_block(
            f"figures/{name}",
            caption if caption is not None else templates.escape_text(info.get("title", plot_id)),
            f"fig:{_slug(plot_id)}",
            provenance_comment(info),
            width,
        )
        text = self.read(pid)
        new = insert_block(text, block, after_section)
        _, entry = self.write(
            pid, new, by=by, action="insert_figure", summary=f"Inserted plot {plot_id}", review=by == "claude"
        )
        assert entry is not None
        return block, entry

    def set_symbols(self, pid: str, colors: dict[str, str]) -> Paper:
        """Binds symbol ids to key colors; written to tmsymbols.tex, which the preamble inputs."""
        paper = self.get(pid)
        for k, v in colors.items():
            if not re.fullmatch(r"#[0-9A-Fa-f]{6}", v) or re.search(r"[{}\\%#]", k):
                raise PaperError(f"Bad symbol color {k!r}: {v!r}")
        paper.symbols = {**paper.symbols, **colors}
        lines = ["% Written by Time Machine Lab from meta.json; edit the symbol colors in the app.\n"]
        for k, v in sorted(paper.symbols.items()):
            name = f"tmsym-{sha(k)[:8]}"
            lines.append(f"\\definecolor{{{name}}}{{HTML}}{{{v[1:].upper()}}}\\tmsymbol{{{k}}}{{{name}}}\n")
        (self.dir(pid) / "tmsymbols.tex").write_text("".join(lines))
        self._write_meta(paper)
        return paper

    def _entry(
        self, by: Actor, action: str, summary: str = "", diff: str = "", review: str = "none"
    ) -> HistoryEntry:
        return HistoryEntry(
            id=uuid.uuid4().hex[:10],
            at=time.time(),
            by=by,
            action=action,
            summary=summary,
            diff=diff,
            review=review,  # type: ignore[arg-type]
        )


_SECTION_RE = re.compile(r"^\\(part|chapter|section|subsection|subsubsection)\*?\{(.*)\}[ \t]*$", re.M)
_LEVEL = {"part": 0, "chapter": 1, "section": 2, "subsection": 3, "subsubsection": 4}


def sections(text: str) -> list[dict]:
    return [
        {"title": m.group(2), "level": _LEVEL[m.group(1)], "line": text.count("\n", 0, m.start()) + 1}
        for m in _SECTION_RE.finditer(text)
    ]


def replace_section(text: str, title: str, new_body: str) -> str:
    """Replaces everything after the heading titled `title` up to the next heading of the same or a
    higher level (or \\end{document} / the bibliography). The heading line itself is kept."""
    heads = list(_SECTION_RE.finditer(text))
    want = title.strip().lower()
    for i, m in enumerate(heads):
        if m.group(2).strip().lower() != want:
            continue
        level = _LEVEL[m.group(1)]
        end = len(text)
        for n in heads[i + 1 :]:
            if _LEVEL[n.group(1)] <= level:
                end = n.start()
                break
        stop = re.compile(r"^\\(end\{document\}|bibliographystyle|bibliography\{|printbibliography)", re.M)
        if s := stop.search(text, m.end(), end):
            end = s.start()
        body = new_body.strip("\n")
        return text[: m.end()] + "\n\n" + body + "\n\n" + text[end:]
    raise PaperError(f"No section titled {title!r}; sections: {[h.group(2) for h in heads]}")


def provenance_comment(info: dict) -> str:
    when = time.strftime("%Y-%m-%d", time.localtime(info.get("exported_at", time.time())))
    parts = [
        f"plot: {info.get('id', '?')}",
        info.get("title", ""),
        info.get("provenance", "unknown"),
        f"exported {when}",
    ]
    return " | ".join(p.replace("\n", " ") for p in parts if p)


def figure_block(
    path: str, caption: str, label: str, comment: str = "", width: str = "0.85\\linewidth"
) -> str:
    """The canonical figure form; the rich editor's serializer writes the same shape."""
    lines = ["\\begin{figure}[htbp]", "  \\centering"]
    if comment:
        lines.append(f"  % {comment}")
    lines += [
        f"  \\includegraphics[width={width}]{{{path}}}",
        f"  \\caption{{{caption}}}",
        f"  \\label{{{label}}}",
        "\\end{figure}",
    ]
    return "\n".join(lines)


def insert_block(text: str, block: str, after_section: str | None = None) -> str:
    """Puts `block` at the end of the named section, else before the bibliography/\\end{document}."""
    end = None
    if after_section:
        heads = list(_SECTION_RE.finditer(text))
        idx = next(
            (i for i, m in enumerate(heads) if m.group(2).strip().lower() == after_section.strip().lower()),
            None,
        )
        if idx is None:
            raise PaperError(f"No section titled {after_section!r}")
        level = _LEVEL[heads[idx].group(1)]
        end = next((n.start() for n in heads[idx + 1 :] if _LEVEL[n.group(1)] <= level), None)
    stop = re.compile(r"^\\(end\{document\}|bibliographystyle|bibliography\{|printbibliography)", re.M)
    if end is None:
        m = stop.search(text)
        end = m.start() if m else len(text)
    else:
        m = stop.search(text, 0, end)
        if m and m.start() > (heads[idx].end() if after_section else 0):
            end = m.start()
    head = text[:end].rstrip("\n")
    return head + "\n\n" + block + "\n\n" + text[end:].lstrip("\n")


def _reverse_apply(diff: str, after: str) -> str | None:
    """Undoes a unified diff on `after`. Returns None if the hunks no longer match."""
    if not diff:
        return after
    lines = after.splitlines(keepends=True)
    hunks = []
    cur: list[str] | None = None
    for line in diff.splitlines(keepends=True):
        if line.startswith("@@"):
            cur = []
            hunks.append((line, cur))
        elif cur is not None and not line.startswith(("---", "+++")):
            cur.append(line)
    offset = 0
    for header, body in hunks:
        m = re.match(r"@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@", header)
        if not m:
            return None
        new_start = int(m.group(3)) - 1 + offset
        new_part = [ln[1:] for ln in body if ln[:1] in (" ", "+")]
        old_part = [ln[1:] for ln in body if ln[:1] in (" ", "-")]
        if int(m.group(4) or 1) == 0:
            new_start += 1
        new_part = [_eol(x) for x in new_part]
        if [_eol(x) for x in lines[new_start : new_start + len(new_part)]] != new_part:
            return None
        lines[new_start : new_start + len(new_part)] = [x if x.endswith("\n") else x + "\n" for x in old_part]
        offset += len(old_part) - len(new_part)
    out = "".join(lines)
    return out


def _eol(s: str) -> str:
    return s if s.endswith("\n") else s + "\n"
