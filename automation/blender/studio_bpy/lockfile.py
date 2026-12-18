"""Write lock and timestamped backups for assets/blender/studio.blend (pure Python).

Only one writer may touch studio.blend at a time: headless jobs acquire
``assets/.work/studio.blend.lock`` (created atomically with O_EXCL) before opening
the file for writing. The interactive GUI (Blender MCP) must respect the same lock.
A lock older than ``stale_after`` seconds is treated as abandoned and replaced.
"""

from __future__ import annotations

import json
import os
import shutil
import time
from pathlib import Path
from typing import Any

LOCK_NAME = "studio.blend.lock"
DEFAULT_STALE_SECONDS = 6 * 60 * 60
BACKUP_KEEP = 5


class LockError(RuntimeError):
    pass


def lock_path(repo_root: Path) -> Path:
    return repo_root / "assets" / ".work" / LOCK_NAME


def read_lock(path: Path) -> dict[str, Any] | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None
    except (OSError, json.JSONDecodeError):
        return {"owner": "unknown", "createdAt": 0}
    return data if isinstance(data, dict) else {"owner": "unknown", "createdAt": 0}


def is_stale(lock: dict[str, Any], now: float, stale_after: float = DEFAULT_STALE_SECONDS) -> bool:
    created = lock.get("createdAt", 0)
    return not isinstance(created, (int, float)) or now - float(created) > stale_after


def acquire(
    path: Path, owner: str, *, now: float | None = None, stale_after: float = DEFAULT_STALE_SECONDS
) -> dict[str, Any]:
    """Creates the lock atomically. Raises LockError when another live writer holds it."""
    stamp = time.time() if now is None else now
    payload = {"owner": owner, "pid": os.getpid(), "createdAt": stamp}
    path.parent.mkdir(parents=True, exist_ok=True)
    for _ in range(2):
        try:
            fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        except FileExistsError:
            existing = read_lock(path)
            if existing is not None and not is_stale(existing, stamp, stale_after):
                raise LockError(
                    f"studio.blend is locked by '{existing.get('owner')}' since "
                    f"{time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(float(existing.get('createdAt', 0))))}"
                ) from None
            path.unlink(missing_ok=True)
            continue
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(payload, handle)
        return payload
    raise LockError("Could not acquire the studio.blend lock")


def release(path: Path, owner: str) -> bool:
    """Removes the lock if (and only if) ``owner`` holds it."""
    existing = read_lock(path)
    if existing is None or existing.get("owner") != owner:
        return False
    path.unlink(missing_ok=True)
    return True


def backup_name(stamp: float) -> str:
    return time.strftime("studio-%Y%m%d-%H%M%S.blend", time.gmtime(stamp))


def make_backup(
    blend: Path, backups_dir: Path, *, now: float | None = None, keep: int = BACKUP_KEEP
) -> Path | None:
    """Copies ``blend`` to backups_dir/studio-<UTC timestamp>.blend and prunes old backups."""
    if not blend.exists():
        return None
    backups_dir.mkdir(parents=True, exist_ok=True)
    target = backups_dir / backup_name(time.time() if now is None else now)
    counter = 1
    while target.exists():
        target = target.with_name(f"{target.stem}-{counter}.blend")
        counter += 1
    shutil.copy2(blend, target)
    prune_backups(backups_dir, keep)
    return target


def prune_backups(backups_dir: Path, keep: int = BACKUP_KEEP) -> list[Path]:
    backups = sorted(backups_dir.glob("studio-*.blend"), key=lambda p: p.name)
    removed = backups[:-keep] if keep > 0 else backups
    for path in removed:
        path.unlink(missing_ok=True)
    return removed
