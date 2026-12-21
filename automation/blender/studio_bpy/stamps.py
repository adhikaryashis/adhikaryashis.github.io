"""Keeps machine details out of rendered files.

Blender writes the .blend file's full path, the date and render figures into every JPEG and
video by default. Published files may only hold repo-relative paths (AGENTS.md §3).
"""

from __future__ import annotations

from typing import Any


def disable_stamps(render: Any) -> None:
    """Turns off every stamp field (burnt-in text and embedded metadata) on ``scene.render``."""
    for name in dir(render):
        if name.startswith("use_stamp"):
            setattr(render, name, False)
