"""Cycles compute device for bakes: cpu, gpu (OptiX, CUDA or HIP) or both."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

from .job import JobError

DEVICES = ("cpu", "gpu", "both")
#: Preference order: OptiX beats or matches CUDA on NVIDIA; HIP is AMD.
BACKENDS = ("OPTIX", "CUDA", "HIP")


def pick_backend(available: Mapping[str, Sequence[str]]) -> str | None:
    """First backend in preference order that has at least one device."""
    return next((backend for backend in BACKENDS if available.get(backend)), None)


def use_device(device: str) -> dict[str, Any]:
    """Applies the choice to the Cycles preferences. Call after ``project.open_project``."""
    if device not in DEVICES:
        raise JobError(f"Unknown device '{device}' (use {', '.join(DEVICES)})")
    import bpy

    prefs = bpy.context.preferences.addons["cycles"].preferences
    if device == "cpu":
        prefs.compute_device_type = "NONE"
        return {"device": device, "backend": None, "names": []}
    available: dict[str, list[str]] = {}
    for backend in BACKENDS:
        try:
            found = prefs.get_devices_for_type(backend)
        except (TypeError, ValueError):  # backend not compiled into this build
            found = []
        available[backend] = [d.name for d in found if d.type == backend]
    backend = pick_backend(available)
    if backend is None:
        raise JobError(f"--device {device}: Cycles found no OptiX, CUDA or HIP device; use --device cpu")
    prefs.compute_device_type = backend
    prefs.get_devices_for_type(backend)
    for item in prefs.devices:
        item.use = item.type == backend or (device == "both" and item.type == "CPU")
    return {"device": device, "backend": backend, "names": available[backend]}
