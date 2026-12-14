"""Headless `claude -p` runs with the tm MCP tools: stream-json parsed into UI events, stop, history."""

import asyncio
import json
import os
import shutil
import subprocess
import sys
import time
import uuid
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, Field

from . import store
from .paths import data_dir, repo_root
from .prompts import SYSTEM, with_context

RunState = Literal["running", "done", "failed", "cancelled"]
TERMINAL = {"done", "failed", "cancelled"}


class RunContext(BaseModel):
    session_id: str | None = Field(default=None, max_length=80)
    papers: list[str] = Field(default_factory=list, max_length=40)
    files: list[str] = Field(default_factory=list, max_length=40)
    plot_ids: list[str] = Field(default_factory=list, max_length=40)
    note: str | None = Field(default=None, max_length=4000)


class RunRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=40000)
    context: RunContext | None = None
    max_turns: int = Field(default=40, ge=1, le=200)
    max_budget_usd: float = Field(default=3.0, gt=0, le=50)
    model: str | None = Field(default=None, max_length=80)


class AgentRun(BaseModel):
    id: str
    prompt: str
    context: RunContext | None = None
    state: RunState = "running"
    created: float = Field(default_factory=time.time)
    finished: float | None = None
    session_id: str | None = None
    text: str = ""
    events: list[dict[str, Any]] = Field(default_factory=list)
    plot_ids: list[str] = Field(default_factory=list)
    entity_ids: list[str] = Field(default_factory=list)
    cost_usd: float | None = None
    num_turns: int | None = None
    duration_ms: int | None = None
    model: str | None = None
    error: str | None = None


def find_claude() -> str | None:
    if exe := os.environ.get("APP_CLAUDE_BIN"):
        return exe
    if exe := shutil.which("claude"):
        return exe
    for p in (
        Path.home() / ".local/bin/claude",
        Path("/opt/homebrew/bin/claude"),
        Path("/usr/local/bin/claude"),
    ):
        if p.is_file():
            return str(p)
    return None


def build_args(run: AgentRun, req: RunRequest, exe: str) -> list[str]:
    session = run.session_id or str(uuid.uuid4())
    run.session_id = session
    resume = req.context is not None and req.context.session_id
    mcp = {
        "mcpServers": {
            "tm": {
                "command": sys.executable,
                "args": ["-m", "app_backend.agent.mcp_server"],
                "env": {
                    "TM_RUN_ID": run.id,
                    "TM_REPO": str(repo_root()),
                    "APP_DATA_DIR": str(data_dir()),
                    "PATH": os.environ.get("PATH", ""),
                },
            }
        }
    }
    args = [
        exe,
        "-p",
        with_context(req.prompt, req.context.model_dump() if req.context else None),
        "--output-format",
        "stream-json",
        "--verbose",
        "--strict-mcp-config",
        "--mcp-config",
        json.dumps(mcp),
        "--setting-sources",
        "project,local",
        "--tools",
        "",
        "--allowedTools",
        "mcp__tm",
        "--append-system-prompt",
        SYSTEM,
        "--max-turns",
        str(req.max_turns),
        "--max-budget-usd",
        str(req.max_budget_usd),
        *(["--resume", session] if resume else ["--session-id", session]),
    ]
    if model := req.model or os.environ.get("APP_CLAUDE_MODEL"):
        args += ["--model", model]
    return args


def _tool_text(content: Any) -> str:
    if isinstance(content, list):
        return "\n".join(c.get("text", "") for c in content if isinstance(c, dict))
    return str(content or "")


class AgentRunner:
    def __init__(self) -> None:
        self._runs: dict[str, AgentRun] = {}
        self._procs: dict[str, asyncio.subprocess.Process] = {}
        self._tasks: dict[str, asyncio.Task[None]] = {}
        self._changed: dict[str, asyncio.Condition] = {}

    def history(self) -> list[dict[str, Any]]:
        live = {r.id: r.model_dump(exclude={"events"}) for r in self._runs.values()}
        saved = [{k: v for k, v in r.items() if k != "events"} for r in store.list_all("runs")]
        merged = {r["id"]: r for r in saved} | live
        return sorted(merged.values(), key=lambda r: r.get("created", 0), reverse=True)

    def get(self, run_id: str) -> AgentRun | None:
        if run_id in self._runs:
            return self._runs[run_id]
        rec = store.load("runs", run_id)
        return AgentRun.model_validate(rec) if rec else None

    def start(self, req: RunRequest) -> AgentRun:
        exe = find_claude()
        if not exe:
            raise RuntimeError("Claude Code not found: install it or set APP_CLAUDE_BIN")
        run = AgentRun(
            id=store.new_id("run"),
            prompt=req.prompt,
            context=req.context,
            session_id=req.context.session_id if req.context else None,
        )
        self._runs[run.id] = run
        self._changed[run.id] = asyncio.Condition()
        self._tasks[run.id] = asyncio.create_task(self._run(run, build_args(run, req, exe)))
        return run

    def cancel(self, run_id: str) -> bool:
        proc = self._procs.get(run_id)
        if proc is None or proc.returncode is not None:
            return False
        self._runs[run_id].state = "cancelled"
        proc.terminate()
        return True

    async def shutdown(self) -> None:
        for rid in list(self._procs):
            self.cancel(rid)
        await asyncio.gather(*self._tasks.values(), return_exceptions=True)

    async def watch(self, run_id: str) -> AsyncIterator[tuple[str, dict[str, Any]]]:
        """(event, data) for everything so far, then live, ending with ("end", run)."""
        run = self.get(run_id)
        if run is None:
            return
        yield "run", run.model_dump(exclude={"events", "text"})
        sent = 0
        cond = self._changed.get(run_id)
        while True:
            for ev in run.events[sent:]:
                yield ev["event"], ev["data"]
            sent = len(run.events)
            if run.state in TERMINAL and (
                cond is None or run_id not in self._tasks or self._tasks[run_id].done()
            ):
                yield "end", run.model_dump(exclude={"events"})
                return
            assert cond is not None
            async with cond:
                await cond.wait()

    async def _emit(self, run: AgentRun, event: str, data: dict[str, Any]) -> None:
        run.events.append({"event": event, "data": data, "t": time.time()})
        async with self._changed[run.id]:
            self._changed[run.id].notify_all()

    async def _notify(self, run: AgentRun) -> None:
        async with self._changed[run.id]:
            self._changed[run.id].notify_all()

    async def _run(self, run: AgentRun, args: list[str]) -> None:
        work = data_dir() / "agent" / "work"
        work.mkdir(parents=True, exist_ok=True)
        names: dict[str, str] = {}
        try:
            proc = await asyncio.create_subprocess_exec(
                *args,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                stdin=subprocess.DEVNULL,
                cwd=work,
                limit=2**24,
                env={**os.environ, "CLAUDE_CODE_ENTRYPOINT": "time-machine-lab"},
            )
            self._procs[run.id] = proc
            assert proc.stdout
            async for raw in proc.stdout:
                try:
                    ev = json.loads(raw)
                except json.JSONDecodeError:
                    continue
                await self._on_event(run, ev, names)
            await proc.wait()
            if run.state == "running":
                if proc.returncode and not run.error:
                    err = (await proc.stderr.read()).decode(errors="replace")[-2000:] if proc.stderr else ""
                    run.error = err or f"claude exited with {proc.returncode}"
                run.state = "failed" if run.error else "done"
        except asyncio.CancelledError:
            run.state = "cancelled"
        except Exception as exc:  # noqa: BLE001
            run.state, run.error = "failed", f"{type(exc).__name__}: {exc}"
        finally:
            proc = self._procs.pop(run.id, None)
            if proc and proc.returncode is None:
                proc.kill()
            run.finished = time.time()
            if run.error:
                await self._emit(run, "error", {"message": run.error})
            store.save("runs", run.model_dump())
            await self._notify(run)

    async def _on_event(self, run: AgentRun, ev: dict[str, Any], names: dict[str, str]) -> None:
        kind = ev.get("type")
        if kind == "system" and ev.get("subtype") == "init":
            run.model = ev.get("model")
            run.session_id = ev.get("session_id") or run.session_id
            await self._emit(
                run,
                "init",
                {
                    "model": run.model,
                    "session_id": run.session_id,
                    "tools": [t for t in ev.get("tools", []) if t.startswith("mcp__")],
                },
            )
        for block in ev.get("message", {}).get("content", []) if kind in ("assistant", "user") else []:
            btype = block.get("type")
            if btype == "text" and block.get("text", "").strip():
                chunk = ("\n\n" if run.text else "") + block["text"].strip()
                run.text += chunk
                await self._emit(run, "delta", {"text": chunk})
            elif btype == "tool_use":
                name = str(block.get("name", "")).removeprefix("mcp__tm__")
                names[block["id"]] = name
                await self._emit(
                    run,
                    "tool",
                    {"id": block["id"], "name": name, "args": block.get("input"), "status": "running"},
                )
            elif btype == "tool_result":
                tid = block.get("tool_use_id", "")
                name, text = names.get(tid, "?"), _tool_text(block.get("content"))
                failed = bool(block.get("is_error"))
                await self._emit(
                    run,
                    "tool",
                    {"id": tid, "name": name, "status": "error" if failed else "done", "result": text[:6000]},
                )
                if not failed:
                    await self._collect(run, name, text)
        if kind == "result":
            run.cost_usd = ev.get("total_cost_usd")
            run.num_turns = ev.get("num_turns")
            run.duration_ms = ev.get("duration_ms")
            run.session_id = ev.get("session_id") or run.session_id
            if ev.get("is_error") or ev.get("subtype", "success") != "success":
                run.error = str(ev.get("result") or ev.get("subtype"))[:2000]
            elif not run.text.strip() and ev.get("result"):
                run.text = str(ev["result"])
                await self._emit(run, "delta", {"text": run.text})
            await self._emit(
                run,
                "usage",
                {"cost_usd": run.cost_usd, "num_turns": run.num_turns, "duration_ms": run.duration_ms},
            )

    async def _collect(self, run: AgentRun, name: str, text: str) -> None:
        try:
            out = json.loads(text)
        except json.JSONDecodeError:
            return
        if not isinstance(out, dict):
            return
        if name == "make_plot" and (pid := out.get("plot_id")):
            run.plot_ids.append(pid)
            if rec := store.load("plots", pid):
                await self._emit(run, "plot", rec)
        elif name == "create_entity" and (eid := out.get("id")):
            run.entity_ids.append(eid)
            await self._emit(run, "entity", store.load("entities", eid) or {"id": eid})
