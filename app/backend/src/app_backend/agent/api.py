import json
from collections.abc import AsyncIterator
from typing import Any

from fastapi import APIRouter, HTTPException, status
from fastapi.responses import StreamingResponse

from . import store
from .runner import AgentRunner, RunRequest
from .tools import describe, load_errors


def _sse(gen: AsyncIterator[tuple[str, dict[str, Any]]]) -> StreamingResponse:
    async def stream() -> AsyncIterator[str]:
        async for event, data in gen:
            yield f"event: {event}\ndata: {json.dumps(data, default=str)}\n\n"

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})


def router(runner: AgentRunner) -> APIRouter:
    r = APIRouter(prefix="/agent", tags=["agent"])

    @r.post("/run")
    async def run(req: RunRequest) -> StreamingResponse:
        try:
            started = runner.start(req)
        except RuntimeError as exc:
            raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from exc
        return _sse(runner.watch(started.id))

    @r.get("/runs")
    def runs() -> list[dict[str, Any]]:
        return runner.history()

    @r.get("/runs/{run_id}")
    def get_run(run_id: str) -> dict[str, Any]:
        run = runner.get(run_id)
        if run is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "No such run")
        return run.model_dump()

    @r.get("/runs/{run_id}/events")
    async def run_events(run_id: str) -> StreamingResponse:
        if runner.get(run_id) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "No such run")
        return _sse(runner.watch(run_id))

    @r.delete("/runs/{run_id}", status_code=status.HTTP_204_NO_CONTENT)
    async def stop(run_id: str) -> None:
        if runner.get(run_id) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "No such run")
        runner.cancel(run_id)

    @r.get("/tools")
    def tools() -> dict[str, Any]:
        return {"tools": describe(), "errors": load_errors()}

    @r.get("/plots")
    def plots() -> list[dict[str, Any]]:
        return store.list_all("plots")

    @r.get("/plots/{plot_id}")
    def plot(plot_id: str) -> dict[str, Any]:
        if (rec := store.load("plots", plot_id)) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "No such plot")
        return rec

    @r.get("/entities")
    def entities() -> list[dict[str, Any]]:
        return store.list_all("entities")

    return r
