from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import APIRouter, Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from . import __version__
from .agent.api import router as agent_router
from .agent.runner import AgentRunner
from .auth import require_token
from .latex.api import latex_router
from .latex.compile import CompileJobs
from .latex.library import PaperLibrary
from .papers.api import Fetcher
from .papers.api import router as papers_router
from .prototype import PrototypeRunner, Run, RunRequest, Status
from .settings import Settings
from .system import SystemInfo, system_info


def create_app(settings: Settings) -> FastAPI:
    prototypes = PrototypeRunner()
    agent = AgentRunner()
    latex_jobs = CompileJobs()

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        await prototypes.shutdown()
        await agent.shutdown()
        await latex_jobs.shutdown()

    app = FastAPI(title="app-backend", version=__version__, lifespan=lifespan)
    app.state.settings = settings
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.allowed_origins),
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/health")
    def health() -> dict[str, str]:
        # Unauthenticated on purpose: the shell polls it before the UI has the token.
        return {"status": "ok"}

    api = APIRouter(prefix="/api", dependencies=[Depends(require_token)])

    @api.get("/system")
    def system() -> SystemInfo:
        return system_info()

    @api.get("/prototypes/status")
    def prototype_status() -> Status:
        return prototypes.status()

    @api.post("/prototypes/runs", status_code=status.HTTP_201_CREATED)
    async def start_prototype(req: RunRequest) -> Run:
        try:
            return prototypes.start(req)
        except RuntimeError as exc:
            raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc

    @api.delete("/prototypes/runs/{run_id}", status_code=status.HTTP_204_NO_CONTENT)
    async def cancel_prototype(run_id: str) -> None:
        if prototypes.get(run_id) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "No such run")
        prototypes.cancel(run_id)

    @api.get("/prototypes/runs/{run_id}/events")
    async def prototype_events(run_id: str) -> StreamingResponse:
        if prototypes.get(run_id) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "No such run")

        async def stream() -> AsyncIterator[str]:
            async for run in prototypes.watch(run_id):
                event = "end" if run.state in {"done", "failed", "cancelled"} else "update"
                yield f"event: {event}\ndata: {run.model_dump_json()}\n\n"

        return StreamingResponse(
            stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"}
        )

    api.include_router(agent_router(agent))
    api.include_router(papers_router(Fetcher()))
    api.include_router(latex_router(PaperLibrary(), latex_jobs))
    app.include_router(api)
    return app
