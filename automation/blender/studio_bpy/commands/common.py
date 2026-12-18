"""Helpers shared by the bpy commands."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..job import Job, JobError
from ..naming import is_kebab, scene_name
from ..project import DEFAULT_BLEND


def env_ids(job: Job) -> list[str]:
    """``params.envIds``: a list of environment ids, or "all" (every folder with a layout.json)."""
    requested = job.params.get("envIds", "all")
    root = job.repo_root / "assets" / "environments"
    if requested == "all":
        return sorted(
            p.name
            for p in root.iterdir()
            if (p / "environment.json").exists() and (p / "layout.json").exists()
        )
    if not isinstance(requested, list) or not requested:
        raise JobError('params.envIds must be a non-empty list or "all"')
    for env_id in requested:
        if not isinstance(env_id, str) or not is_kebab(env_id):
            raise JobError(f"Invalid environment id {env_id!r}")
        if not (root / env_id / "environment.json").exists():
            raise JobError(f"Unknown environment '{env_id}'")
    return list(requested)


def blend_path(job: Job) -> Path:
    return job.blend_file or job.repo_path(DEFAULT_BLEND)


def load_env(job: Job, env_id: str) -> dict[str, Any]:
    return json.loads(
        (job.repo_root / "assets" / "environments" / env_id / "environment.json").read_text("utf-8")
    )


def require_scene(env_id: str) -> Any:
    import bpy

    scene = bpy.data.scenes.get(scene_name(env_id))
    if scene is None:
        raise JobError(f"studio.blend has no scene {scene_name(env_id)}; run asset:build first")
    return scene
