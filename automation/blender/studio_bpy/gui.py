"""Helpers for the interactive Blender GUI (used by agents through the Blender MCP).

The same builders as the headless ``build-scene`` job run here, so GUI and headless
results match. Usage inside the GUI (execute_blender_code)::

    import sys; sys.path.insert(0, "<repo>/automation/blender")
    from studio_bpy import gui
    gui.reload_modules()
    result = gui.build(repo_root, ["living-pavilion"])

Safety: ``build`` only proceeds when the session is the unsaved default startup
scene or studio.blend itself, takes the studio.blend write lock (owner ``gui``),
writes a timestamped backup and saves compressed. While the GUI holds the lock,
headless build jobs refuse to write studio.blend.
"""

from __future__ import annotations

import importlib
import sys
from pathlib import Path
from typing import Any

import bpy

GUI_OWNER = "gui"


class GuiSafetyError(RuntimeError):
    pass


def reload_modules() -> list[str]:
    """Reloads studio_bpy modules so edits on disk take effect in a running GUI."""
    names = sorted(n for n in sys.modules if n == "studio_bpy" or n.startswith("studio_bpy."))
    for name in names:
        if name != "studio_bpy.gui":
            importlib.reload(sys.modules[name])
    return names


def session_state(blend: Path) -> str:
    """'studio' (studio.blend open), 'startup' (untouched default scene) or 'other'."""
    current = bpy.data.filepath
    if current and Path(current).resolve() == blend.resolve():
        return "studio"
    if not current:
        names = {o.name for o in bpy.data.objects}
        if names <= {"Cube", "Light", "Camera"} and len(bpy.data.scenes) == 1:
            return "startup"
    return "other"


def show_scene(env_id: str, camera_view: bool = True) -> str:
    """Makes SCN_<id> the GUI's active scene and frames the viewport through its default camera."""
    scene = bpy.data.scenes[f"SCN_{env_id}"]
    window = bpy.context.window or bpy.context.window_manager.windows[0]
    window.scene = scene
    for area in window.screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces[0]
            space.shading.type = "MATERIAL"
            if camera_view and scene.camera is not None:
                space.region_3d.view_perspective = "CAMERA"
            area.tag_redraw()
    return scene.name


def build(repo_root: str | Path, env_ids: list[str], show: str | None = None) -> dict[str, Any]:
    from . import lockfile, project, scene
    from .spec import load_spec

    root = Path(repo_root)
    blend = root / project.DEFAULT_BLEND
    state = session_state(blend)
    if state == "other":
        raise GuiSafetyError("The GUI holds another file or unsaved work; refusing to replace it.")
    if state == "studio" and bpy.data.is_dirty:
        raise GuiSafetyError("studio.blend has unsaved GUI changes; save or discard them first.")
    lock = lockfile.lock_path(root)
    existing = lockfile.read_lock(lock)
    if existing is None or existing.get("owner") != GUI_OWNER:
        lockfile.acquire(lock, GUI_OWNER)
    backup = lockfile.make_backup(blend, root / "assets" / ".work" / "backups")
    if state == "startup" and blend.exists():
        bpy.ops.wm.open_mainfile(filepath=str(blend))
    project.enable_cycles()
    scene.FRESH_LIB_MESHES.clear()
    results = {env_id: scene.build_environment(load_spec(root, env_id), root, print) for env_id in env_ids}
    scene.remove_default_scene()
    project.save_project(blend)
    shown = show_scene(show or env_ids[-1])
    return {"backup": backup.name if backup else None, "environments": results, "shown": shown}


def release_lock(repo_root: str | Path) -> bool:
    """Releases the GUI's studio.blend lock (call before headless build jobs)."""
    from . import lockfile

    return lockfile.release(lockfile.lock_path(Path(repo_root)), GUI_OWNER)
