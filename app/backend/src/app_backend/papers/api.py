import asyncio
import json
from collections.abc import AsyncIterator
from typing import Any

from fastapi import APIRouter, HTTPException, status
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

from . import library


class FetchRequest(BaseModel):
    only: list[str] | None = Field(default=None, max_length=500)
    force: bool = False


class Fetcher:
    """One library fetch at a time; progress kept so a reopened page can follow it."""

    def __init__(self) -> None:
        self.state: dict[str, Any] = {"running": False, "done": 0, "total": 0, "counts": {}, "last": None}
        self.task: asyncio.Task[None] | None = None
        self.changed = asyncio.Condition()

    async def _bump(self, **kw: Any) -> None:
        self.state.update(kw)
        async with self.changed:
            self.changed.notify_all()

    def start(self, req: FetchRequest) -> None:
        if self.task and not self.task.done():
            return
        loop = asyncio.get_running_loop()

        def progress(i: int, n: int, item: dict[str, Any]) -> None:
            counts = dict(self.state["counts"])
            counts[item["status"]] = counts.get(item["status"], 0) + 1
            asyncio.run_coroutine_threadsafe(self._bump(done=i, total=n, counts=counts, last=item), loop)

        async def work() -> None:
            await self._bump(
                running=True, done=0, total=len(library.citations()), counts={}, last=None, error=None
            )
            try:
                await asyncio.to_thread(library.fetch_all, progress, req.only, req.force)
            except Exception as exc:  # noqa: BLE001
                await self._bump(error=f"{type(exc).__name__}: {exc}")
            finally:
                await asyncio.sleep(0.05)
                await self._bump(running=False)

        self.task = asyncio.create_task(work())

    async def watch(self) -> AsyncIterator[dict[str, Any]]:
        while True:
            yield dict(self.state)
            if not self.state["running"]:
                return
            async with self.changed:
                await self.changed.wait()


def router(fetcher: Fetcher) -> APIRouter:
    r = APIRouter(prefix="/papers", tags=["papers"])

    def entry(pid: str) -> dict[str, Any]:
        if (e := library.get(pid)) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "No such paper")
        return e

    @r.get("")
    def papers() -> list[dict[str, Any]]:
        return library.entries()

    @r.get("/search")
    def search(q: str = "", topic: str | None = None, limit: int = 30) -> list[dict[str, Any]]:
        return library.search(q, topic, min(limit, 200))

    @r.get("/fetch")
    def fetch_status() -> dict[str, Any]:
        return fetcher.state

    @r.post("/fetch")
    async def fetch(req: FetchRequest) -> StreamingResponse:
        fetcher.start(req)

        async def stream() -> AsyncIterator[str]:
            await asyncio.sleep(0)
            async for s in fetcher.watch():
                yield f"event: {'update' if s['running'] else 'end'}\ndata: {json.dumps(s, default=str)}\n\n"

        return StreamingResponse(
            stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"}
        )

    @r.get("/{pid}")
    def paper(pid: str) -> dict[str, Any]:
        return entry(pid)

    @r.get("/{pid}/text")
    def text(pid: str) -> dict[str, Any]:
        e = entry(pid)
        return {"id": pid, "text": library.text(e), "markdown": library.raw_source(e)}

    @r.get("/{pid}/pdf")
    def pdf(pid: str) -> FileResponse:
        p = library.pdf_path(entry(pid))
        if p is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "No PDF for this paper (fetch the library first)")
        return FileResponse(p, media_type="application/pdf")

    return r
