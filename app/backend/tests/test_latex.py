import base64
import os
import struct
import time
import zlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app_backend.agent.tools import latex as tools
from app_backend.app import create_app
from app_backend.latex import PaperError, PaperLibrary, find_engine, templates
from app_backend.latex.compile import parse_log
from app_backend.latex.library import replace_section, sha
from app_backend.settings import Settings

AUTH = {"Authorization": "Bearer t"}


def png(w: int = 64, h: int = 40) -> bytes:
    raw = b"".join(
        b"\x00" + b"".join(bytes((x * 4 % 256, y * 6 % 256, 160)) for x in range(w)) for y in range(h)
    )

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")
    )


@pytest.fixture
def lib(tmp_path, monkeypatch):
    monkeypatch.setenv("TML_DATA_DIR", str(tmp_path))
    lib = PaperLibrary(tmp_path)
    tools.set_library(lib)
    yield lib
    tools.set_library(None)


def test_create_duplicate_rename_delete_restore(lib):
    p = lib.create("Clock drift", "temporal")
    d = lib.dir(p.id)
    assert {x.name for x in d.iterdir()} >= {"main.tex", "refs.bib", "figures", "meta.json"}
    tex = lib.read(p.id)
    assert "\\definecolor{tmpal0}{HTML}{1D9E75}" in tex and "\\newcommand{\\sym}" in tex
    assert p.created_by == "user" and p.history[0].action == "create"

    dup = lib.duplicate(p.id)
    assert dup.title == "Clock drift (copy)" and lib.read(dup.id) == tex
    assert lib.rename(dup.id, "Second").title == "Second"

    lib.delete(dup.id)
    assert [x.id for x in lib.all()] == [p.id]
    assert [x.id for x in lib.list_trash()] == [dup.id]
    lib.restore(dup.id)
    assert len(lib.all()) == 2
    with pytest.raises(PaperError):
        lib.create("x", "nope")


def test_outline_and_bad_ids(lib):
    p = lib.create("Plan", "article", "claude", outline=["Intro", "100% done & dusted"])
    tex = lib.read(p.id)
    assert "\\section{Intro}" in tex and "\\section{100\\% done \\& dusted}" in tex
    assert p.created_by == "claude"
    with pytest.raises(PaperError):
        lib.dir("../etc")


def test_write_conflict_and_autosave_coalescing(lib):
    p = lib.create("A")
    t0 = lib.read(p.id)
    lib.write(p.id, t0 + "% one\n", base_rev=sha(t0), action="autosave")
    with pytest.raises(PaperError) as e:
        lib.write(p.id, "stale", base_rev=sha(t0))
    assert e.value.code == 409
    lib.write(p.id, t0 + "% one\n% two\n", action="autosave")
    hist = lib.get(p.id).history
    assert [h.action for h in hist] == ["create", "autosave"]
    assert "+% one" in hist[-1].diff and "+% two" in hist[-1].diff


def test_section_replace():
    text = "\\section{A}\n\nold a\n\n\\subsection{A1}\n\nsub\n\n\\section{B}\n\nb\n\\end{document}\n"
    out = replace_section(text, "a", "new a")
    assert out.startswith("\\section{A}\n\nnew a\n\n\\section{B}")
    out = replace_section(text, "B", "nb")
    assert out.endswith("\\section{B}\n\nnb\n\n\\end{document}\n")


def test_claude_edit_review_accept_and_reject(lib):
    p = lib.create("Rev")
    r = tools.edit_paper(
        {
            "paper_id": p.id,
            "search": "State the problem and why it matters.",
            "replace": "Clocks drift.",
            "summary": "tighten intro",
        }
    )
    assert r["review"] == "pending" and "+Clocks drift." in r["diff"]
    assert "Clocks drift." in lib.read(p.id)
    lib.review(p.id, r["edit_id"], accept=False)
    assert "Clocks drift." not in lib.read(p.id)
    assert "State the problem" in lib.read(p.id)

    r2 = tools.edit_paper({"paper_id": p.id, "section": "Conclusion", "replace": "Done."})
    # A user edit elsewhere after Claude's edit; reject still undoes only Claude's hunk.
    lib.write(p.id, lib.read(p.id).replace("Describe what was done.", "We measured."))
    lib.review(p.id, r2["edit_id"], accept=False)
    tex = lib.read(p.id)
    assert "We measured." in tex and "What the results mean" in tex

    r3 = tools.edit_paper({"paper_id": p.id, "search": "First finding.", "replace": "One."})
    lib.review(p.id, r3["edit_id"], accept=True)
    assert [h.review for h in lib.get(p.id).history if h.by == "claude"] == [
        "rejected",
        "rejected",
        "accepted",
    ]
    assert tools.edit_paper({"paper_id": p.id, "search": "nope", "replace": "x"})["error"]


def test_tool_registry_shape():
    names = [t["name"] for t in tools.TOOLS]
    assert names == [
        "latex_list_papers",
        "latex_read_paper",
        "latex_create_paper",
        "latex_edit_paper",
        "latex_insert_figure",
        "latex_compile_paper",
    ]
    for t in tools.TOOLS:
        assert callable(t["handler"]) and t["input_schema"]["type"] == "object" and t["description"]


def test_parse_log_formats():
    tectonic = (
        "note: Running TeX ...\n"
        "error: main.tex:14: Undefined control sequence\n"
        "warning: main.tex:20: LaTeX Warning: Reference `fig:x' on page 1 undefined on input line 20.\n"
        "error: halted on potentially-recoverable error as specified\n"
        "error: something bad happened inside XeTeX; its output follows:\n"
        "! Undefined control sequence.\nl.14 \\nosuchmacro\n"
        "error: the XeTeX engine had an unrecoverable error\n"
    )
    errs, warns = parse_log(tectonic)
    assert [(e.line, e.message) for e in errs] == [(14, "Undefined control sequence")]
    assert warns[0].line == 20
    pdflatex = "! Missing $ inserted.\n<inserted text>\n                $\nl.33 a_b\n          \n"
    errs, _ = parse_log(pdflatex)
    assert [(e.line, e.message) for e in errs] == [(33, "Missing $ inserted")]


def test_api_flow(lib):
    with TestClient(create_app(Settings(token="t"))) as c:
        assert {t["id"] for t in c.get("/api/latex/templates", headers=AUTH).json()} == {
            "article",
            "note",
            "temporal",
        }
        p = c.post("/api/latex/papers", json={"title": "Api", "template": "note"}, headers=AUTH).json()
        src = c.get(f"/api/latex/papers/{p['id']}/source", headers=AUTH).json()
        assert src["sections"][0]["title"] == "Question"
        ok = c.put(
            f"/api/latex/papers/{p['id']}/source",
            headers=AUTH,
            json={"text": src["text"] + "% x\n", "base_rev": src["rev"]},
        )
        assert ok.status_code == 200
        stale = c.put(
            f"/api/latex/papers/{p['id']}/source", headers=AUTH, json={"text": "y", "base_rev": src["rev"]}
        )
        assert stale.status_code == 409
        fig = c.post(
            f"/api/latex/papers/{p['id']}/figures",
            headers=AUTH,
            json={"name": "My Plot!.png", "data_b64": base64.b64encode(png()).decode()},
        )
        assert fig.json()["path"] == "figures/My-Plot.png"
        assert (
            c.get(f"/api/latex/papers/{p['id']}/figures/My-Plot.png", headers=AUTH).content[:4] == b"\x89PNG"
        )
        assert c.get(f"/api/latex/papers/{p['id']}/pdf", headers=AUTH).status_code == 404
        assert c.delete(f"/api/latex/papers/{p['id']}", headers=AUTH).status_code == 204
        assert c.get(f"/api/latex/papers/{p['id']}", headers=AUTH).status_code == 404


needs_tex = pytest.mark.skipif(find_engine() is None, reason="no LaTeX engine installed")


@needs_tex
def test_compile_with_inserted_figure_makes_pdf(lib):
    p = tools.create_paper({"title": "Compiled paper", "template": "temporal"})
    lib.put_plot_export(
        "drift-1", {"title": "Drift vs time", "provenance": "computed-from-austins-model"}, {"png": png()}
    )
    ins = tools.insert_figure({"paper_id": p["paper_id"], "plot_id": "drift-1", "after_section": "Plots"})
    assert "\\includegraphics[width=0.85\\linewidth]{figures/plot-drift-1.png}" in ins["inserted"]
    assert "% plot: drift-1 | Drift vs time | computed-from-austins-model" in ins["inserted"]
    tex = lib.read(p["paper_id"])
    assert tex.index("Insert stored plots") < tex.index("plot-drift-1") < tex.index("\\section{Discussion}")
    res = tools.compile_paper({"paper_id": p["paper_id"]})
    assert res["ok"], res
    assert res["pages"] > 0
    assert (lib.dir(p["paper_id"]) / "build" / "main.pdf").stat().st_size > 1000


@needs_tex
def test_compile_error_has_line_number(lib):
    p = lib.create("Broken")
    tex = lib.read(p.id).replace("State the problem and why it matters.", "\\nosuchmacro here")
    lib.write(p.id, tex)
    line = tex.splitlines().index("\\nosuchmacro here") + 1
    res = tools.compile_paper({"paper_id": p.id})
    assert not res["ok"]
    assert any(e["line"] == line and "Undefined control sequence" in e["message"] for e in res["errors"]), res


@needs_tex
def test_compile_job_streams_over_sse(lib):
    with TestClient(create_app(Settings(token="t"))) as c:
        p = c.post("/api/latex/papers", json={"title": "Sse", "template": "note"}, headers=AUTH).json()
        assert c.post(f"/api/latex/papers/{p['id']}/compile", headers=AUTH).status_code == 202
        t0 = time.time()
        with c.stream("GET", f"/api/latex/papers/{p['id']}/compile/events", headers=AUTH) as r:
            body = "".join(r.iter_text())
        assert "event: end" in body and time.time() - t0 < 240
        assert c.get(f"/api/latex/papers/{p['id']}/pdf", headers=AUTH).content[:4] == b"%PDF"


FIXTURES = Path(__file__).resolve().parents[2] / "src" / "latex" / "__fixtures__"


def _fixture_texts() -> dict[str, str]:
    out = {f"{k}.tex": templates.render(k, "Fixture paper", "A. Author") for k in templates.TEMPLATES}
    out["outline.tex"] = templates.render("article", "Outlined", "", ["Intro", "50% & more"])
    return out


def test_template_fixtures_match_frontend_copies():
    """The frontend round-trip test reads these; regenerate with UPDATE_FIXTURES=1."""
    if os.environ.get("UPDATE_FIXTURES"):
        FIXTURES.mkdir(exist_ok=True)
        for name, text in _fixture_texts().items():
            (FIXTURES / name).write_text(text)
    for name, text in _fixture_texts().items():
        assert (FIXTURES / name).read_text() == text, f"{name} is stale; run with UPDATE_FIXTURES=1"
