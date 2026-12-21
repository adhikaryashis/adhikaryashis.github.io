"""Fly-through frame checks.

EEVEE can start returning black frames shortly before it crashes (seen on a 2 GB card). Those
files must never be reused or encoded.
"""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path

#: A frame whose 95th-percentile brightness is below this is black.
BLACK = 0.02


def drop_black_frames(frames_dir: Path, brightness: Callable[[Path], float]) -> int:
    """Deletes black (or unreadable) f_*.png frames; returns how many."""
    dropped = 0
    for frame in sorted(frames_dir.glob("f_*.png")):
        try:
            black = brightness(frame) < BLACK
        except RuntimeError:  # truncated by a crash
            black = True
        if black:
            frame.unlink()
            dropped += 1
    return dropped
