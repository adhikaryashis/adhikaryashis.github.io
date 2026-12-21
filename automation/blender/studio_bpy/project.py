"""Opening and saving the single studio project file (bpy)."""

from __future__ import annotations

from pathlib import Path

import addon_utils
import bpy

DEFAULT_BLEND = "assets/blender/studio.blend"


def enable_cycles() -> None:
    """--factory-startup does not enable Cycles; render and build jobs must turn it on explicitly."""
    addon_utils.enable("cycles", default_set=True, persistent=True)
    if "cycles" not in bpy.context.preferences.addons:
        raise RuntimeError("The Cycles add-on could not be enabled")
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "NONE"  # CPU by default; bake jobs pick a GPU in devices.use_device


def open_project(path: Path) -> bool:
    """Opens studio.blend if it exists. Returns False when starting a new project."""
    if path.exists():
        bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False)
        enable_cycles()
        return True
    enable_cycles()
    return False


def save_project(path: Path) -> None:
    """Saves compressed, with external textures referenced relative to the file."""
    from .scene import relativise_images

    path.parent.mkdir(parents=True, exist_ok=True)
    for image in bpy.data.images:
        if image.packed_file is not None and image.source == "FILE":
            image.unpack(method="USE_ORIGINAL")
    relativise_images(path)
    bpy.context.preferences.filepaths.save_version = (
        0  # backups live in assets/.work/backups instead of .blend1
    )
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True, relative_remap=True, copy=False)
