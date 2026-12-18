"""Command dispatch (runs inside Blender)."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from ..job import Job


def dispatch(job: Job, log: Callable[[str], None]) -> Any:
    if job.command == "probe":
        from .probe import run
    elif job.command == "build-scene":
        from .build_scene import run
    elif job.command == "inspect-scene":
        from .inspect_scene import run
    elif job.command == "validate-scene":
        from .validate_scene import run
    elif job.command == "export-glb":
        from .export_glb import run
    elif job.command == "render":
        from .render import run
    elif job.command == "bake":
        from .bake import run
    elif job.command == "flythrough":
        from .flythrough import run
    else:  # pragma: no cover — parse_job already rejects unknown commands
        raise ValueError(f"Unknown command {job.command}")
    return run(job, log)
