"""inspect-scene: read-only snapshot of each environment scene (names, triangles, images...)."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from ..job import Job
from .common import blend_path, env_ids, require_scene


def run(job: Job, log: Callable[[str], None]) -> dict[str, Any]:
    from .. import project, scene

    if not project.open_project(blend_path(job)):
        raise FileNotFoundError("assets/blender/studio.blend does not exist; run asset:build first")
    return {env_id: scene.snapshot(require_scene(env_id), job.repo_root) for env_id in env_ids(job)}
