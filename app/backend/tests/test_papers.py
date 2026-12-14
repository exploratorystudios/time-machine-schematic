import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfWriter

from app_backend.agent.paths import repo_root
from app_backend.app import create_app
from app_backend.papers import library
from app_backend.settings import Settings

AUTH = {"Authorization": "Bearer t"}


@pytest.fixture(autouse=True)
def data(tmp_path, monkeypatch):
    monkeypatch.setenv("APP_DATA_DIR", str(tmp_path / "data"))


def test_citations_file_is_well_formed_and_points_at_real_lines():
    doc = json.loads(library.CITATIONS.read_text())
    cites = doc["citations"]
    assert len(cites) >= 50
    assert len({c["id"] for c in cites}) == len(cites)
    for c in cites:
        assert c["title"] and isinstance(c["authors"], list) and c["cited_in"], c["id"]
        assert c["url"] is None or c["url"].startswith(("http://", "https://"))
        for where in c["cited_in"]:
            assert (repo_root() / where["file"]).is_file(), where
    # spot-check line numbers on text files
    checked = 0
    for c in cites:
        for w in c["cited_in"]:
            p = repo_root() / w["file"]
            if p.suffix in (".html", ".md", ".js", ".py") and w.get("line"):
                lines = p.read_text(encoding="utf-8", errors="replace").splitlines()
                assert w["line"] <= len(lines), w
                checked += 1
    assert checked > 50


def test_austins_documents_are_in_the_library():
    ents = {e["id"]: e for e in library.entries()}
    guide = ents["austin-research-archive-temporal-field-tests-temporal-mechanics-guide-pdf"]
    assert guide["origin"] == "austin" and guide["has_pdf"] and library.pdf_path(guide).is_file()
    paper = ents["austin-temporal-mechanics-html"]
    assert "<" not in library.text(paper)[:500] and len(library.text(paper)) > 5000
    md = next(e for e in ents.values() if e["format"] == "markdown")
    assert library.raw_source(md)


def _pdf_bytes():
    w = PdfWriter()
    w.add_blank_page(width=72, height=72)
    buf = BytesIO()
    w.write(buf)
    return buf.getvalue()


@pytest.fixture
def server():
    pdf = _pdf_bytes()
    pages = {
        "/paper.pdf": (200, "application/pdf", pdf),
        "/landing": (
            200,
            "text/html",
            b'<html><head><meta name="citation_pdf_url" '
            b'content="http://127.0.0.1:{port}/paper.pdf"></head><body>abs</body></html>',
        ),
        "/paywall": (403, "text/html", b"no"),
        "/facts": (200, "text/html", b"<html><body><p>Mass 1.898e27 kg</p></body></html>"),
        "/abstract": (200, "text/html", b"<html><body>Abstract. Buy this article for $39.</body></html>"),
        "/article": (
            200,
            "text/html",
            b"<html><title>Open</title><body><p>" + b"word " * 4000 + b"</p></body></html>",
        ),
    }

    class H(BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            code, ctype, body = pages.get(self.path, (404, "text/plain", b""))
            body = body.replace(b"{port}", str(self.server.server_port).encode())
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *a):
            pass

    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_port}"
    srv.shutdown()


def test_fetch_classifies_pdf_landing_paywall_and_html(server, monkeypatch):
    cites = [
        {"id": "a", "title": "A", "authors": [], "url": f"{server}/paper.pdf", "cited_in": []},
        {"id": "b", "title": "B", "authors": [], "url": f"{server}/landing", "cited_in": []},
        {"id": "c", "title": "C", "authors": [], "url": f"{server}/paywall", "cited_in": []},
        {"id": "d", "title": "D", "authors": [], "url": f"{server}/article", "cited_in": []},
        {"id": "e", "title": "E", "authors": [], "url": None, "cited_in": []},
        {"id": "f", "title": "F", "authors": [], "url": f"{server}/facts", "cited_in": []},
        {"id": "g", "title": "G", "authors": [], "url": f"{server}/abstract", "cited_in": []},
    ]
    monkeypatch.setattr(library, "citations", lambda: cites)
    monkeypatch.setattr(library.time, "sleep", lambda s: None)
    seen = []
    counts = library.fetch_all(lambda i, n, item: seen.append((i, n, item["status"])))
    assert [s for *_, s in seen] == ["fetched", "fetched", "paywalled", "html", "no-url", "html", "paywalled"]
    assert counts == {"fetched": 2, "paywalled": 2, "html": 2, "no-url": 1}
    assert (library.lib_dir() / "a.pdf").is_file() and (library.lib_dir() / "d.txt").is_file()
    assert library.manifest()["b"]["tried"][-1].endswith("/paper.pdf")
    # a second pass skips what's already fetched
    again = []
    library.fetch_all(lambda i, n, item: again.append(item["fetched_at"]))
    assert again[0] == library.manifest()["a"]["fetched_at"]


def test_arxiv_abstract_becomes_pdf():
    assert library._candidate("https://arxiv.org/abs/1905.10393") == "https://arxiv.org/pdf/1905.10393"
    assert library._candidate("https://example.org/x") == "https://example.org/x"


def test_papers_api():
    with TestClient(create_app(Settings(token="t"))) as c:
        lst = c.get("/api/papers", headers=AUTH).json()
        assert any(e["origin"] == "cited" for e in lst) and any(e["origin"] == "austin" for e in lst)
        pid = "austin-temporal-mechanics-html"
        assert c.get(f"/api/papers/{pid}/text", headers=AUTH).json()["text"]
        guide = "austin-research-archive-temporal-field-tests-temporal-mechanics-guide-pdf"
        r = c.get(f"/api/papers/{guide}/pdf", headers=AUTH)
        assert r.status_code == 200 and r.content.startswith(b"%PDF")
        assert c.get("/api/papers/nope", headers=AUTH).status_code == 404
        hits = c.get("/api/papers/search", params={"q": "Schwarzschild"}, headers=AUTH).json()
        assert hits
