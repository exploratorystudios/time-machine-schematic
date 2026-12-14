"""LaTeX paper library: papers as folders, templates, and a PDF compile pipeline."""

from .compile import CompileResult, TexError, compile_paper, find_engine
from .library import Paper, PaperError, PaperLibrary, default_data_dir

__all__ = [
    "CompileResult",
    "Paper",
    "PaperError",
    "PaperLibrary",
    "TexError",
    "compile_paper",
    "default_data_dir",
    "find_engine",
]
