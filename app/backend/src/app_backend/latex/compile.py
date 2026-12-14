"""Compile a paper to PDF with tectonic (preferred), latexmk or pdflatex, and parse the errors.

The engine is looked up on PATH plus the usual Homebrew/TeX Live locations; `TML_TEX_ENGINE`
can point at a specific binary. Tectonic fetches its package bundle on first use and caches it.
"""

import asyncio
import contextlib
import os
import re
import shutil
import time
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass, field
from pathlib import Path

from pydantic import BaseModel
from pypdf import PdfReader

ENGINES = ("tectonic", "latexmk", "pdflatex")
EXTRA_DIRS = ("/opt/homebrew/bin", "/usr/local/bin", "/Library/TeX/texbin", str(Path.home() / ".cargo/bin"))
TIMEOUT_SECONDS = 240


class TexError(BaseModel):
    line: int | None = None
    file: str = "main.tex"
    message: str
    severity: str = "error"


class CompileResult(BaseModel):
    ok: bool
    engine: str
    seconds: float
    pdf: str | None = None
    pages: int = 0
    errors: list[TexError] = []
    warnings: list[TexError] = []
    log_tail: str = ""


@dataclass
class Engine:
    name: str
    path: str


def find_engine(prefer: str | None = None) -> Engine | None:
    if env := os.environ.get("TML_TEX_ENGINE"):
        p = Path(env)
        if p.exists():
            return Engine(p.stem, str(p))
    search = os.environ.get("PATH", "") + os.pathsep + os.pathsep.join(EXTRA_DIRS)
    order = (prefer, *ENGINES) if prefer else ENGINES
    for name in order:
        if name and (path := shutil.which(name, path=search)):
            return Engine(name, path)
    return None


def engines() -> list[dict]:
    search = os.environ.get("PATH", "") + os.pathsep + os.pathsep.join(EXTRA_DIRS)
    return [{"name": n, "path": shutil.which(n, path=search)} for n in ENGINES]


def command(engine: Engine, outdir: Path) -> list[str]:
    if engine.name == "tectonic":
        return [engine.path, "-X", "compile", "main.tex", "--outdir", str(outdir), "--keep-logs", "--synctex"]
    if engine.name == "latexmk":
        return [
            engine.path,
            "-pdf",
            "-interaction=nonstopmode",
            "-file-line-error",
            "-halt-on-error",
            f"-outdir={outdir}",
            "main.tex",
        ]
    return [
        engine.path,
        "-interaction=nonstopmode",
        "-file-line-error",
        "-halt-on-error",
        f"-output-directory={outdir}",
        "main.tex",
    ]


_FILE_LINE = re.compile(r"^(?:error: )?(?:\./)?([\w./-]+\.(?:tex|bib|sty|cls)):(\d+): (.+)$")
_BANG = re.compile(r"^! (.+)$")
_LNUM = re.compile(r"^l\.(\d+) ")
_WARN = re.compile(r"^(?:warning: )?(?:(?:\./)?([\w./-]+\.tex):(\d+): )?(LaTeX|Package \w+) Warning: (.+)$")
_TECTONIC_ERR = re.compile(r"^error: (.+)$")
# tectonic's summary lines around a real error; they carry no location or cause.
_TECTONIC_NOISE = (
    "halted on potentially-recoverable error",
    "See the LaTeX manual",
    "something bad happened inside",
    "engine had an unrecoverable error",
)


def parse_log(text: str) -> tuple[list[TexError], list[TexError]]:
    """Errors and warnings from tectonic's console output or a TeX .log (-file-line-error style)."""
    errors: list[TexError] = []
    warnings: list[TexError] = []
    lines = text.splitlines()
    seen: set[tuple] = set()

    def add(bucket: list[TexError], err: TexError) -> None:
        err.message = err.message.rstrip(".")
        key = (err.file, err.line, err.message, err.severity)
        if key not in seen:
            seen.add(key)
            bucket.append(err)

    for i, raw in enumerate(lines):
        line = raw.rstrip()
        if m := _WARN.match(line):
            msg = m.group(4)
            ln = int(m.group(2)) if m.group(2) else None
            if ln is None and (lm := re.search(r"on input line (\d+)", msg)):
                ln = int(lm.group(1))
            add(warnings, TexError(line=ln, file=m.group(1) or "main.tex", message=msg, severity="warning"))
        elif m := _FILE_LINE.match(line):
            add(errors, TexError(file=m.group(1).lstrip("./"), line=int(m.group(2)), message=m.group(3)))
        elif m := _BANG.match(line):
            ln = None
            for nxt in lines[i + 1 : i + 12]:
                if lm := _LNUM.match(nxt):
                    ln = int(lm.group(1))
                    break
            add(errors, TexError(line=ln, message=m.group(1)))
        elif (m := _TECTONIC_ERR.match(line)) and not _FILE_LINE.match(line):
            msg = m.group(1)
            if any(n in msg for n in _TECTONIC_NOISE):
                continue
            add(errors, TexError(message=msg))
    # A bare "! msg" usually duplicates a file:line error with the same text; keep the located one.
    located = {e.message for e in errors if e.line is not None}
    errors = [e for e in errors if e.line is not None or e.message not in located]
    return errors, warnings


def pdf_pages(path: Path) -> int:
    try:
        return len(PdfReader(path).pages)
    except Exception:
        return 0


@dataclass
class CompileRun:
    lines: list[str] = field(default_factory=list)
    result: CompileResult | None = None


async def compile_paper(
    paper_dir: Path, prefer: str | None = None, on_line: Callable[[str], None] | None = None
) -> CompileResult:
    engine = find_engine(prefer)
    start = time.monotonic()
    if engine is None:
        return CompileResult(
            ok=False,
            engine="none",
            seconds=0,
            errors=[TexError(message="No LaTeX engine found. Install tectonic: brew install tectonic")],
        )
    outdir = paper_dir / "build"
    outdir.mkdir(exist_ok=True)
    proc = await asyncio.create_subprocess_exec(
        *command(engine, outdir),
        cwd=paper_dir,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.STDOUT,
        stdin=asyncio.subprocess.DEVNULL,
    )
    out: list[str] = []
    assert proc.stdout is not None

    async def pump() -> None:
        assert proc.stdout is not None
        async for chunk in proc.stdout:
            line = chunk.decode(errors="replace").rstrip("\n")
            out.append(line)
            if on_line:
                on_line(line)

    try:
        await asyncio.wait_for(asyncio.gather(pump(), proc.wait()), TIMEOUT_SECONDS)
    except TimeoutError:
        proc.kill()
        out.append(f"Timed out after {TIMEOUT_SECONDS}s")
    except asyncio.CancelledError:
        proc.kill()
        raise
    text = "\n".join(out)
    log = outdir / "main.log"
    if engine.name != "tectonic" and log.exists():
        text = log.read_text(errors="replace")
    errors, warnings = parse_log(text)
    pdf = outdir / "main.pdf"
    fresh = pdf.exists() and pdf.stat().st_mtime >= time.time() - (time.monotonic() - start) - 2
    ok = proc.returncode == 0 and fresh
    if not ok and not errors:
        errors = [TexError(message=f"{engine.name} exited with code {proc.returncode}")]
    return CompileResult(
        ok=ok,
        engine=engine.name,
        seconds=round(time.monotonic() - start, 2),
        pdf="build/main.pdf" if pdf.exists() else None,
        pages=pdf_pages(pdf) if pdf.exists() else 0,
        errors=errors,
        warnings=warnings[:50],
        log_tail="\n".join(out[-40:]),
    )


class CompileJobs:
    """One compile at a time per paper; subscribers get each log line and the final result."""

    def __init__(self) -> None:
        self._runs: dict[str, CompileRun] = {}
        self._tasks: dict[str, asyncio.Task[None]] = {}
        self._cond: dict[str, asyncio.Condition] = {}

    def start(self, key: str, paper_dir: Path) -> None:
        task = self._tasks.get(key)
        if task and not task.done():
            return
        run = CompileRun()
        self._runs[key] = run
        cond = self._cond.setdefault(key, asyncio.Condition())
        loop = asyncio.get_running_loop()

        def on_line(line: str) -> None:
            run.lines.append(line)
            loop.create_task(self._notify(cond))

        async def go() -> None:
            try:
                run.result = await compile_paper(paper_dir, on_line=on_line)
            except Exception as exc:
                run.result = CompileResult(
                    ok=False, engine="?", seconds=0, errors=[TexError(message=str(exc))]
                )
            await self._notify(cond)

        self._tasks[key] = asyncio.create_task(go())

    @staticmethod
    async def _notify(cond: asyncio.Condition) -> None:
        async with cond:
            cond.notify_all()

    async def watch(self, key: str) -> AsyncIterator[tuple[str, object]]:
        run = self._runs.get(key)
        if run is None:
            return
        cond = self._cond[key]
        sent = 0
        while True:
            while sent < len(run.lines):
                yield "log", run.lines[sent]
                sent += 1
            if run.result is not None:
                yield "result", run.result
                return
            async with cond:
                with contextlib.suppress(TimeoutError):
                    await asyncio.wait_for(cond.wait(), 0.5)

    async def shutdown(self) -> None:
        for t in self._tasks.values():
            t.cancel()
        await asyncio.gather(*self._tasks.values(), return_exceptions=True)
