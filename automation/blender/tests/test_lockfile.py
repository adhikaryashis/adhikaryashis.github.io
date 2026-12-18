import pytest

from studio_bpy import lockfile


def test_acquire_release(tmp_path):
    lock = lockfile.lock_path(tmp_path)
    payload = lockfile.acquire(lock, "job:1", now=1000.0)
    assert payload["owner"] == "job:1" and lock.exists()
    with pytest.raises(lockfile.LockError):
        lockfile.acquire(lock, "gui", now=1001.0)
    assert lockfile.release(lock, "gui") is False
    assert lockfile.release(lock, "job:1") is True
    assert not lock.exists()


def test_stale_lock_is_replaced(tmp_path):
    lock = lockfile.lock_path(tmp_path)
    lockfile.acquire(lock, "old", now=0.0)
    payload = lockfile.acquire(lock, "new", now=10.0, stale_after=5.0)
    assert payload["owner"] == "new"
    assert lockfile.read_lock(lock)["owner"] == "new"


def test_corrupt_lock_counts_as_stale(tmp_path):
    lock = lockfile.lock_path(tmp_path)
    lock.parent.mkdir(parents=True)
    lock.write_text("not json", encoding="utf-8")
    assert lockfile.is_stale(lockfile.read_lock(lock), now=1e9)
    assert lockfile.read_lock(tmp_path / "missing") is None


def test_backups_are_timestamped_and_pruned(tmp_path):
    blend = tmp_path / "studio.blend"
    backups = tmp_path / "backups"
    assert lockfile.make_backup(blend, backups) is None
    blend.write_bytes(b"BLENDER")
    made = [lockfile.make_backup(blend, backups, now=1_700_000_000 + i, keep=3) for i in range(5)]
    assert made[0].name == lockfile.backup_name(1_700_000_000)
    remaining = sorted(p.name for p in backups.glob("*.blend"))
    assert len(remaining) == 3 and remaining[-1] == made[-1].name
    same = lockfile.make_backup(blend, backups, now=1_700_000_004, keep=10)
    assert same.name.endswith("-1.blend")
