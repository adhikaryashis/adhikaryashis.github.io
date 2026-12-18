"""Pure layout math for scene templates (no bpy).

Layouts (assets/environments/<id>/layout.json) are authored in glTF / web
coordinates — metres, Y up, -Z = "north" — the same frame as environment.json.
Items are placed by their *base centre* (y = the bottom of the item) and a
rotation in degrees about +Y; rotation 0 means the item's front faces +Z.
"""

from __future__ import annotations

import hashlib
import json
import math
from dataclasses import dataclass
from typing import Any

from .geometry import Vec3, gltf_to_blender

DEFAULT_WALL_THICKNESS = 0.25


@dataclass(frozen=True)
class ItemTransform:
    """Blender-space placement of an item: base-centre location and Z rotation (degrees)."""

    location: Vec3
    rotation_z_deg: float


def item_transform(item: dict[str, Any]) -> ItemTransform:
    position = item.get("position", [0.0, 0.0, 0.0])
    if len(position) != 3:
        raise ValueError(f"item '{item.get('id')}' needs a 3-component position")
    return ItemTransform(gltf_to_blender(tuple(float(v) for v in position)), float(item.get("rotation", 0.0)))


def item_size(item: dict[str, Any]) -> tuple[float, float, float]:
    """(width, height, depth) in metres; every component must be positive."""
    size = item.get("size")
    if not isinstance(size, list) or len(size) != 3:
        raise ValueError(f"item '{item.get('id')}' needs size [width, height, depth]")
    w, h, d = (float(v) for v in size)
    if min(w, h, d) <= 0:
        raise ValueError(f"item '{item.get('id')}' has a non-positive size")
    return (w, h, d)


def footprint(item: dict[str, Any]) -> tuple[float, float, float, float]:
    """Axis-aligned footprint (min_x, max_x, min_z, max_z) in glTF space after rotation."""
    w, _, d = item_size(item)
    x, _, z = (float(v) for v in item["position"])
    angle = math.radians(float(item.get("rotation", 0.0)))
    c, s = abs(math.cos(angle)), abs(math.sin(angle))
    half_x = (w * c + d * s) / 2
    half_z = (w * s + d * c) / 2
    return (x - half_x, x + half_x, z - half_z, z + half_z)


def item_top(item: dict[str, Any]) -> float:
    """Height of the top surface in glTF Y."""
    return float(item["position"][1]) + item_size(item)[1]


def instance_key(item: dict[str, Any], materials: dict[str, str]) -> str:
    """Stable key for mesh sharing: identical kind + size + params + resolved materials share one mesh."""
    payload = {
        "kind": item["kind"],
        "size": [round(float(v), 4) for v in item["size"]],
        "params": item.get("params", {}),
        "materials": dict(sorted(materials.items())),
    }
    digest = hashlib.sha1(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()[:8]
    return f"{item['kind']}-{digest}"


def spread(count: int, length: float, margin: float = 0.0) -> list[float]:
    """Centres of ``count`` equal cells across ``length`` (centred on 0), after ``margin`` at both ends."""
    if count <= 0:
        return []
    usable = length - 2 * margin
    if usable <= 0:
        raise ValueError("Margin leaves no usable length")
    step = usable / count
    return [-usable / 2 + step * (i + 0.5) for i in range(count)]


def flute_centres(length: float, pitch: float) -> list[float]:
    """Centres of vertical flutes of width ``pitch`` filling ``length`` (whole flutes only)."""
    if pitch <= 0 or length <= 0:
        raise ValueError("Length and pitch must be positive")
    count = int(math.floor(length / pitch + 1e-9))
    return spread(count, count * pitch)


def mullion_positions(width: float, panes: int) -> list[float]:
    """Positions (from the opening centre) of the mullions dividing ``panes`` equal panes."""
    if panes < 1:
        raise ValueError("A window needs at least one pane")
    step = width / panes
    return [-width / 2 + step * i for i in range(1, panes)]


@dataclass(frozen=True)
class PortalFrame:
    index: int
    z: float
    outer_w: float
    outer_h: float
    aperture_w: float
    aperture_h: float
    depth: float
    #: (aperture_w, aperture_h, depth) of the nested inner ring, or None.
    nested: tuple[float, float, float] | None


def portal_sequence(config: dict[str, Any]) -> list[PortalFrame]:
    """Frames of the hero colonnade, from the threshold (``firstZ``) towards -Z.

    ``taper`` (0–0.5) narrows the apertures progressively so the sequence reads as
    nested apertures receding towards the courtyard.
    """
    count = int(config["count"])
    if count < 1:
        raise ValueError("A colonnade needs at least one portal")
    first_z = float(config["firstZ"])
    spacing = float(config["spacing"])
    outer_w, outer_h = (float(v) for v in config["outer"])
    ap_w, ap_h = (float(v) for v in config["aperture"])
    depth = float(config["depth"])
    taper = float(config.get("taper", 0.0))
    if not 0 <= taper < 0.5:
        raise ValueError("taper must be in [0, 0.5)")
    nested_cfg = config.get("nested")
    frames: list[PortalFrame] = []
    for i in range(count):
        t = i / max(1, count - 1)
        scale = 1 - taper * t
        w, h = ap_w * scale, ap_h * scale
        if w >= outer_w or h >= outer_h:
            raise ValueError("Portal aperture must be smaller than the frame")
        nested = None
        if nested_cfg:
            inset = float(nested_cfg["inset"])
            nested = (w - 2 * inset, h - inset, float(nested_cfg["depth"]))
            if nested[0] <= 0 or nested[1] <= 0:
                raise ValueError("Nested inset is larger than the aperture")
        frames.append(PortalFrame(i, first_z - i * spacing, outer_w, outer_h, w, h, depth, nested))
    return frames


def ceiling_slabs(
    frames: list[PortalFrame], gap: float, start_z: float | None = None
) -> list[tuple[float, float]]:
    """Roof slabs (z_near, z_far) between consecutive portal frames, leaving a skylight
    slot of ``gap`` metres behind each frame. Returns spans in glTF Z (near > far)."""
    spans: list[tuple[float, float]] = []
    if start_z is not None and frames:
        first = frames[0]
        near_face = first.z + first.depth / 2
        if start_z > near_face:
            spans.append((start_z, near_face))
    for a, b in zip(frames, frames[1:], strict=False):
        near = a.z - a.depth / 2 - gap
        far = b.z + b.depth / 2
        if near - far > 1e-3:
            spans.append((near, far))
    return spans


def inside_bounds(point: Vec3, bounds_min: Vec3, bounds_max: Vec3, tolerance: float = 1e-6) -> bool:
    return all(
        lo - tolerance <= p <= hi + tolerance for p, lo, hi in zip(point, bounds_min, bounds_max, strict=True)
    )


def room_bounds(dimensions: dict[str, float]) -> tuple[Vec3, Vec3]:
    """Interior box of a room centred on the origin (glTF space)."""
    w, d, h = float(dimensions["width"]), float(dimensions["depth"]), float(dimensions["height"])
    return ((-w / 2, 0.0, -d / 2), (w / 2, h, d / 2))


def items_outside_room(
    layout: dict[str, Any], dimensions: dict[str, float], tolerance: float = 0.05
) -> list[str]:
    """Ids of interior items (``exterior`` falsy) whose footprint or top leaves the room."""
    lo, hi = room_bounds(dimensions)
    pits = (layout.get("shell") or {}).get("pits", [])
    outside: list[str] = []
    for item in layout.get("items", []):
        if item.get("exterior"):
            continue
        x0, x1, z0, z1 = footprint(item)
        bottom = float(item["position"][1])
        floor = lo[1]
        for pit in pits:  # items standing in a sunken pit may go down to the pit floor
            (cx, cz), (pw, pd) = pit["center"], pit["size"]
            if cx - pw / 2 <= x0 and x1 <= cx + pw / 2 and cz - pd / 2 <= z0 and z1 <= cz + pd / 2:
                floor = min(floor, -float(pit.get("depth", 0.8)))
        if (
            x0 < lo[0] - tolerance
            or x1 > hi[0] + tolerance
            or z0 < lo[2] - tolerance
            or z1 > hi[2] + tolerance
            or bottom < floor - tolerance
            or item_top(item) > hi[1] + tolerance
        ):
            outside.append(str(item.get("id")))
    return outside


def scale_matches(dimensions: dict[str, float], measured_size: Vec3, tolerance: float = 0.35) -> bool:
    """True when a measured interior size (w, h, d in glTF axes) is within ``tolerance`` (relative)
    of the declared dimensions — catches centimetre/inch export mistakes (factor 100 / 39.37)."""
    declared = (float(dimensions["width"]), float(dimensions["height"]), float(dimensions["depth"]))
    return all(abs(m - d) <= tolerance * d for m, d in zip(measured_size, declared, strict=True))


# --- Sourced models ------------------------------------------------------------------------------


@dataclass(frozen=True)
class ModelChoice:
    """A CC0 model (assets/source/models/<key>/) standing in for a procedural template."""

    key: str
    #: "footprint": fit width × depth (seating, books); "height": fit the height (stools, vases, plants).
    fit: str
    #: Decimation target for the imported mesh (triangles).
    max_triangles: int


MODEL_FOR_KIND: dict[str, ModelChoice] = {
    "armchair": ModelChoice("armchair", "footprint", 12000),
    "lounge-chair": ModelChoice("armchair", "footprint", 12000),
    "chair": ModelChoice("dining-chair", "footprint", 9000),
    "stool": ModelChoice("bar-stool", "height", 7000),
    "vase": ModelChoice("vase", "height", 3000),
    "bowl": ModelChoice("bowl", "height", 3000),
    "books": ModelChoice("books", "footprint", 9000),
}


def model_choice(item: dict[str, Any]) -> ModelChoice | None:
    """The sourced model for a layout item, or None to use the procedural template.

    ``params.model = false`` forces the procedural template; ``params.model = "<key>"`` picks a model.
    """
    params = item.get("params", {})
    requested = params.get("model")
    if requested is False:
        return None
    kind = item.get("kind")
    if isinstance(requested, str):
        base = MODEL_FOR_KIND.get(str(kind))
        return ModelChoice(
            requested, base.fit if base else "footprint", base.max_triangles if base else 12000
        )
    if kind == "table" and params.get("base") == "pedestal":
        return ModelChoice("bistro-table", "height", 5000)
    if kind == "plant" and params.get("pot", True) is not False and "pot" in item.get("slots", {}):
        return ModelChoice("potted-plant", "height", 45000)
    return MODEL_FOR_KIND.get(str(kind))


def model_scale(fit: str, model_size: tuple[float, float, float], item: tuple[float, float, float]) -> float:
    """Uniform scale fitting a model (width X, depth Y, height Z) into an item (width, height, depth)."""
    mw, md, mh = (max(1e-6, v) for v in model_size)
    w, h, d = item
    if fit == "height":
        return h / mh
    if fit == "footprint":
        return min(w / mw, d / md)
    raise ValueError(f"Unknown fit '{fit}'")
