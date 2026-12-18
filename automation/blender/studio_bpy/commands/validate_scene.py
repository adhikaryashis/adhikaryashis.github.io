"""validate-scene: naming, scale, cameras, hotspots, doors, materials and texture paths."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from ..job import Job
from ..validation import status_of, validate_snapshot
from .common import blend_path, env_ids, load_env, require_scene


def run(job: Job, log: Callable[[str], None]) -> dict[str, Any]:
    from .. import project, scene

    if not project.open_project(blend_path(job)):
        raise FileNotFoundError("assets/blender/studio.blend does not exist; run asset:build first")
    results: dict[str, Any] = {}
    for env_id in env_ids(job):
        env = load_env(job, env_id)
        snap = scene.snapshot(require_scene(env_id), job.repo_root)
        budgets = job.params.get("maxTriangles", {})
        issues = validate_snapshot(snap, env, budgets.get(env_id) if isinstance(budgets, dict) else None)
        results[env_id] = {"status": status_of(issues), "issues": issues, "triangles": snap["triangles"]}
        log(f"{env_id}: {results[env_id]['status']} ({len(issues)} issues)")
    return results
