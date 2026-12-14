import os
import sys
from pathlib import Path

APP_ID = "com.exploratorystudios.timemachinelab"


def repo_root() -> Path:
    """The research repo (Austin's files live here; the app is in app/)."""
    if env := os.environ.get("TM_REPO"):
        return Path(env).resolve()
    return Path(__file__).resolve().parents[5]


def data_dir() -> Path:
    """Per-user app data: agent runs, plots, entities, the fetched paper library. Never the repo."""
    if env := os.environ.get("APP_DATA_DIR"):
        d = Path(env)
    elif sys.platform == "darwin":
        d = Path.home() / "Library" / "Application Support" / APP_ID
    elif sys.platform == "win32":
        d = Path(os.environ.get("APPDATA", Path.home())) / APP_ID
    else:
        d = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share")) / APP_ID
    d.mkdir(parents=True, exist_ok=True)
    return d


def inside(base: Path, rel: str) -> Path:
    """`rel` resolved under `base`, refusing anything that escapes it."""
    p = (base / rel).resolve()
    if p != base.resolve() and base.resolve() not in p.parents:
        raise ValueError(f"path escapes {base.name}: {rel}")
    return p
