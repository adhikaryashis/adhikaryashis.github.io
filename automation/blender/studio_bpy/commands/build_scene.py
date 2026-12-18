"""build-scene: (re)builds SCN_<id> for the requested environments and saves studio.blend.

Takes the studio.blend write lock, writes a timestamped backup first and saves compressed
with external (relative) texture paths.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from ..job import Job
from ..lockfile import acquire, lock_path, make_backup, release
from ..spec import load_spec
from .common import blend_path, env_ids


def run(job: Job, log: Callable[[str], None]) -> dict[str, Any]:
    from .. import project, scene, sourced

    targets = env_ids(job)
    blend = blend_path(job)
    lock = lock_path(job.repo_root)
    owner = f"job:{job.job_id}"
    acquire(lock, owner, stale_after=float(job.params.get("lockStaleSeconds", 6 * 3600)))
    try:
        backup = make_backup(blend, job.repo_root / "assets" / ".work" / "backups")
        if backup:
            log(f"backup written: {backup.name}")
        existed = project.open_project(blend)
        log(f"{'opened' if existed else 'creating'} studio project; building {', '.join(targets)}")
        scene.FRESH_LIB_MESHES.clear()
        sourced.reset()
        results = {}
        for env_id in targets:
            spec = load_spec(job.repo_root, env_id)
            results[env_id] = scene.build_environment(spec, job.repo_root, log)
        scene.remove_default_scene()
        project.save_project(blend)
        log("saved studio.blend (compressed)")
        return {
            "blendFile": blend.relative_to(job.repo_root).as_posix(),
            "backup": backup.relative_to(job.repo_root).as_posix() if backup else None,
            "environments": results,
        }
    finally:
        release(lock, owner)
