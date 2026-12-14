"""HTTP routes for the paper library, mounted under /api/latex."""

import base64
import binascii
import json
from collections.abc import AsyncIterator

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

from . import templates
from .compile import CompileJobs, CompileResult, engines, find_engine
from .library import PaperError, PaperLibrary, sections, sha


class CreateReq(BaseModel):
    title: str = Field(max_length=300)
    template: str = "article"
    outline: list[str] | None = None
    author: str = ""
    created_by: str = "user"


class SourceReq(BaseModel):
    text: str
    base_rev: str | None = None
    name: str = "main.tex"
    autosave: bool = True


class RenameReq(BaseModel):
    title: str = Field(max_length=300)


class FigureReq(BaseModel):
    name: str
    data_b64: str


class ReviewReq(BaseModel):
    accept: bool


class PlotExportReq(BaseModel):
    plot_id: str
    title: str = ""
    provenance: str = ""
    pdf_b64: str | None = None
    png_b64: str | None = None


class InsertFigureReq(BaseModel):
    plot_id: str
    caption: str | None = None
    after_section: str | None = None


class SymbolsReq(BaseModel):
    colors: dict[str, str]


def _err(exc: PaperError) -> HTTPException:
    return HTTPException(exc.code, str(exc))


def latex_router(lib: PaperLibrary, jobs: CompileJobs) -> APIRouter:
    r = APIRouter(prefix="/latex", tags=["latex"])

    def guard(fn, *a, **kw):
        try:
            return fn(*a, **kw)
        except PaperError as exc:
            raise _err(exc) from exc

    @r.get("/templates")
    def list_templates() -> list[dict]:
        return [{"id": k, "label": v["label"]} for k, v in templates.TEMPLATES.items()]

    @r.get("/engine")
    def engine() -> dict:
        e = find_engine()
        return {"engine": e.name if e else None, "path": e.path if e else None, "all": engines()}

    @r.get("/papers")
    def list_papers() -> list[dict]:
        return [lib.summary(p) for p in lib.all()]

    @r.post("/papers", status_code=201)
    def create(req: CreateReq) -> dict:
        by = "claude" if req.created_by == "claude" else "user"
        p = guard(lib.create, req.title, req.template, by, req.outline, req.author)
        return lib.summary(p)

    @r.get("/papers/{pid}")
    def get(pid: str) -> dict:
        p = guard(lib.get, pid)
        return {**lib.summary(p), "history": [h.model_dump() for h in p.history]}

    @r.patch("/papers/{pid}")
    def rename(pid: str, req: RenameReq) -> dict:
        return lib.summary(guard(lib.rename, pid, req.title))

    @r.post("/papers/{pid}/duplicate", status_code=201)
    def duplicate(pid: str) -> dict:
        return lib.summary(guard(lib.duplicate, pid))

    @r.delete("/papers/{pid}", status_code=204)
    def delete(pid: str) -> None:
        guard(lib.delete, pid)

    @r.get("/trash")
    def trash() -> list[dict]:
        return [p.model_dump(exclude={"history"}) for p in lib.list_trash()]

    @r.post("/trash/{pid}/restore")
    def restore(pid: str) -> dict:
        return lib.summary(guard(lib.restore, pid))

    @r.get("/papers/{pid}/source")
    def source(pid: str, name: str = "main.tex") -> dict:
        text = guard(lib.read, pid, name)
        return {"text": text, "rev": sha(text), "sections": sections(text)}

    @r.put("/papers/{pid}/source")
    def save(pid: str, req: SourceReq) -> dict:
        action = "autosave" if req.autosave else "save"
        guard(lib.write, pid, req.text, "user", req.base_rev, req.name, action)
        return {"rev": sha(req.text)}

    @r.post("/papers/{pid}/figures", status_code=201)
    def add_figure(pid: str, req: FigureReq) -> dict:
        try:
            data = base64.b64decode(req.data_b64, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise HTTPException(400, "data_b64 is not base64") from exc
        return {"path": guard(lib.add_figure, pid, req.name, data)}

    @r.get("/papers/{pid}/figures/{name}")
    def figure(pid: str, name: str) -> FileResponse:
        return FileResponse(guard(lib.figure_path, pid, name))

    @r.get("/plot-exports")
    def plot_exports() -> list[dict]:
        return lib.plot_exports()

    @r.post("/plot-exports", status_code=201)
    def put_plot_export(req: PlotExportReq) -> dict:
        files = {}
        try:
            for ext, b64 in (("pdf", req.pdf_b64), ("png", req.png_b64)):
                if b64:
                    files[ext] = base64.b64decode(b64, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise HTTPException(400, "export is not base64") from exc
        if not files:
            raise HTTPException(400, "send pdf_b64 or png_b64")
        meta = {"title": req.title, "provenance": req.provenance}
        return guard(lib.put_plot_export, req.plot_id, meta, files)

    @r.post("/papers/{pid}/insert-figure")
    def insert_figure(pid: str, req: InsertFigureReq) -> dict:
        block, entry = guard(lib.insert_figure, pid, req.plot_id, "user", req.caption, req.after_section)
        return {"block": block, "history_id": entry.id}

    @r.put("/papers/{pid}/symbols")
    def symbols(pid: str, req: SymbolsReq) -> dict:
        return lib.summary(guard(lib.set_symbols, pid, req.colors))

    @r.post("/papers/{pid}/compile", status_code=202)
    async def compile_(pid: str) -> dict:
        jobs.start(pid, guard(lib.dir, pid))
        return {"started": True}

    @r.get("/papers/{pid}/compile/events")
    async def compile_events(pid: str) -> StreamingResponse:
        guard(lib.dir, pid)

        async def stream() -> AsyncIterator[str]:
            async for _kind, payload in jobs.watch(pid):
                if isinstance(payload, CompileResult):
                    yield f"event: end\ndata: {payload.model_dump_json()}\n\n"
                else:
                    yield f"event: log\ndata: {json.dumps(payload)}\n\n"

        return StreamingResponse(
            stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"}
        )

    @r.get("/papers/{pid}/pdf")
    def pdf(pid: str) -> FileResponse:
        path = guard(lib.dir, pid) / "build" / "main.pdf"
        if not path.exists():
            raise HTTPException(404, "Not compiled yet")
        return FileResponse(path, media_type="application/pdf", headers={"Cache-Control": "no-store"})

    @r.get("/papers/{pid}/reviews/{eid}")
    def review_get(pid: str, eid: str) -> dict:
        return guard(lib.review_snapshot, pid, eid)

    @r.post("/papers/{pid}/reviews/{eid}")
    def review(pid: str, eid: str, req: ReviewReq) -> dict:
        p = guard(lib.review, pid, eid, req.accept)
        return {**lib.summary(p), "history": [h.model_dump() for h in p.history]}

    return r
