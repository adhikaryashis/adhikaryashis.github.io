"""Lightmap helpers (pure Python, no bpy): chart packing, normalisation, the glTF contract
and a 16-bit PNG writer.

Contract with the web viewer (one GLB per environment):
  * lightmaps: assets/exports/<id>/<version>/lightmaps/<layer>-<preset>.png, 16-bit RGB,
    linear light divided by ``intensity`` (the brightest useful value ≈ 1.0);
  * every baked mesh keeps its lightmap UVs as the second UV map (TEXCOORD_1) and carries the
    node extra ``lightmap = "<layer>"``;
  * the scene extra ``lightmaps`` is a JSON string
    {"presets": ["day", "night"], "layers": [...], "intensity": <scale>}.
"""

from __future__ import annotations

import json
import math
import struct
import zlib
from dataclasses import dataclass

PRESETS = ("day", "night")
#: Lightmap preset → render lighting preset used for the bake.
BAKE_LIGHTING = {"day": "afternoon", "night": "night"}
LIGHTMAP_UV = "lightmap"
LARGE_LAYERS = ("floor", "walls", "structure", "ceiling")


@dataclass(frozen=True)
class Placement:
    x: float
    y: float
    rotated: bool


def layer_resolution(layer: str, default: int = 1024, large: int = 2048) -> int:
    return large if layer in LARGE_LAYERS else default


def pack_rects(sizes: list[tuple[float, float]], margin: float) -> tuple[list[Placement], float]:
    """Shelf-packs rectangles (any unit) into a square.

    Returns each rectangle's lower-left corner (in the input unit, margin included) and the
    side length of the square that holds them; divide by it to normalise into 0–1 UV space.
    Rectangles are rotated so they lie flat (width ≥ height), which packs shelves tighter.
    """
    if not sizes:
        return [], 1.0
    items = []
    for index, (w, h) in enumerate(sizes):
        rotated = h > w
        rw, rh = (h, w) if rotated else (w, h)
        items.append((rh + 2 * margin, rw + 2 * margin, index, rotated))
    items.sort(key=lambda item: (-item[0], -item[1], item[2]))
    area = sum(h * w for h, w, _, _ in items)
    widest = max(w for _, w, _, _ in items)
    side = max(math.sqrt(area) * 1.05, widest)
    while True:
        placements: list[Placement | None] = [None] * len(sizes)
        x = y = shelf = 0.0
        for h, w, index, rotated in items:
            if x + w > side + 1e-9:
                y += shelf
                x = shelf = 0.0
            placements[index] = Placement(x + margin, y + margin, rotated)
            x += w
            shelf = max(shelf, h)
        used = y + shelf
        if used <= side + 1e-9:
            return [p for p in placements if p is not None], side
        side *= 1.04


def normalisation_scale(percentiles: list[float], floor: float = 1e-4) -> float:
    """One scale for every map of an environment: the largest per-map high percentile."""
    useful = [p for p in percentiles if p > 0]
    return max(max(useful, default=floor), floor)


def to_uint16(value: float, scale: float) -> int:
    return max(0, min(65535, round(value / scale * 65535)))


def contract_property(layers: list[str], intensity: float) -> str:
    return json.dumps(
        {"presets": list(PRESETS), "layers": list(layers), "intensity": round(float(intensity), 6)},
        separators=(",", ":"),
    )


def png16(width: int, height: int, rgb_rows_big_endian: bytes) -> bytes:
    """Encodes a 16-bit RGB PNG from raw big-endian samples, rows top to bottom."""
    stride = width * 6
    if len(rgb_rows_big_endian) != stride * height:
        raise ValueError("pixel buffer does not match width × height × 3 × 2 bytes")
    raw = bytearray()
    for row in range(height):
        raw.append(0)  # filter: none
        raw += rgb_rows_big_endian[row * stride : (row + 1) * stride]

    def chunk(kind: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + kind
            + data
            + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
        )

    header = struct.pack(">IIBBBBB", width, height, 16, 2, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(bytes(raw), 6))
        + chunk(b"IEND", b"")
    )


# --- Fly-through path -------------------------------------------------------------------------------


def catmull_rom(
    p0: tuple[float, ...], p1: tuple[float, ...], p2: tuple[float, ...], p3: tuple[float, ...], t: float
) -> tuple[float, ...]:
    t2, t3 = t * t, t * t * t
    return tuple(
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
        for a, b, c, d in zip(p0, p1, p2, p3, strict=True)
    )


def closed_loop(points: list[tuple[float, ...]], frames: int, density: int = 64) -> list[tuple[float, ...]]:
    """Samples a closed Catmull-Rom loop through ``points`` at constant speed.

    Frame ``frames`` would equal frame 0, so playing the frames on repeat is seamless.
    """
    n = len(points)
    if n < 2:
        raise ValueError("a loop needs at least two points")
    dense: list[tuple[float, ...]] = []
    for i in range(n):
        p0, p1, p2, p3 = points[(i - 1) % n], points[i], points[(i + 1) % n], points[(i + 2) % n]
        dense += [catmull_rom(p0, p1, p2, p3, k / density) for k in range(density)]
    dense.append(dense[0])
    cumulative = [0.0]
    for a, b in zip(dense, dense[1:], strict=False):
        cumulative.append(cumulative[-1] + math.dist(a, b))
    total = cumulative[-1]
    samples = []
    j = 0
    for f in range(frames):
        target = total * f / frames
        while cumulative[j + 1] < target:
            j += 1
        seg = cumulative[j + 1] - cumulative[j]
        u = 0.0 if seg < 1e-12 else (target - cumulative[j]) / seg
        samples.append(tuple(a + (b - a) * u for a, b in zip(dense[j], dense[j + 1], strict=True)))
    return samples


#: Lighting preset → (baked lightmap, emission strength) for EEVEE stills and fly-throughs.
PRESET_LIGHTMAP: dict[str, tuple[str, float]] = {
    "morning": ("day", 0.9),
    "afternoon": ("day", 1.0),
    "golden-hour": ("day", 0.82),
    "evening": ("night", 0.8),
    "night": ("night", 1.0),
}


def preset_lightmap(preset_id: str) -> tuple[str, float]:
    try:
        return PRESET_LIGHTMAP[preset_id]
    except KeyError as error:
        raise ValueError(f"no lightmap mapping for preset '{preset_id}'") from error


def _circular_smooth(values: list[tuple[float, ...]], sigma: float) -> list[tuple[float, ...]]:
    """Gaussian smoothing of a closed sequence (wraps around), sigma in samples."""
    if sigma <= 0:
        return list(values)
    n = len(values)
    radius = min(n // 2, max(1, int(3 * sigma)))
    offsets = range(-radius, radius + 1)
    weights = [math.exp(-0.5 * (k / sigma) ** 2) for k in offsets]
    total = sum(weights)
    dims = len(values[0])
    out = []
    for i in range(n):
        acc = [0.0] * dims
        for w, k in zip(weights, offsets, strict=True):
            v = values[(i + k) % n]
            for d in range(dims):
                acc[d] += w * v[d]
        out.append(tuple(a / total for a in acc))
    return out


def _unit(v: tuple[float, ...]) -> tuple[float, ...]:
    length = math.sqrt(sum(c * c for c in v)) or 1.0
    return tuple(c / length for c in v)


def _lerp(a: tuple[float, ...], b: tuple[float, ...], u: float) -> tuple[float, ...]:
    return tuple(x + (y - x) * u for x, y in zip(a, b, strict=True))


def camera_loop(
    views: list[tuple[tuple[float, ...], tuple[float, ...]]],
    frames: int,
    density: int = 64,
    position_sigma: float = 0.15,
    heading_sigma: float = 0.5,
    turn_weight: float = 0.5,
) -> list[tuple[tuple[float, ...], tuple[float, ...]]]:
    """A seamless camera loop through (position, look-at target) views → [(position, unit direction)].

    * the path is a closed Catmull-Rom spline through the positions, Gaussian-smoothed along the
      loop (``position_sigma`` × ``density`` samples), so acceleration has no jumps at the knots;
    * the heading (unit look direction) is smoothed more strongly (``heading_sigma``), so turns
      ease in and out instead of snapping at each viewpoint;
    * frames are spaced at constant arc length: metres travelled plus ``turn_weight`` metres per
      radian turned (a turn on the spot still takes time);
    * frame ``frames`` would equal frame 0 and is not emitted, so playing on repeat is seamless.
    """
    n = len(views)
    if n < 2:
        raise ValueError("a loop needs at least two views")
    dense_p: list[tuple[float, ...]] = []
    dense_t: list[tuple[float, ...]] = []
    for i in range(n):
        quad = [views[(i + k) % n] for k in (-1, 0, 1, 2)]
        for k in range(density):
            u = k / density
            dense_p.append(catmull_rom(quad[0][0], quad[1][0], quad[2][0], quad[3][0], u))
            dense_t.append(catmull_rom(quad[0][1], quad[1][1], quad[2][1], quad[3][1], u))
    dense_p = _circular_smooth(dense_p, position_sigma * density)
    raw = [
        _unit(tuple(t - p for t, p in zip(tt, pp, strict=True)))
        for tt, pp in zip(dense_t, dense_p, strict=True)
    ]
    directions = [_unit(d) for d in _circular_smooth(raw, heading_sigma * density)]
    m = len(dense_p)
    cumulative = [0.0]
    for i in range(m):
        a, b = directions[i], directions[(i + 1) % m]
        dot = max(-1.0, min(1.0, sum(x * y for x, y in zip(a, b, strict=True))))
        step = math.dist(dense_p[i], dense_p[(i + 1) % m]) + turn_weight * math.acos(dot)
        cumulative.append(cumulative[-1] + step)
    total = cumulative[-1]
    samples = []
    j = 0
    for f in range(frames):
        target = total * f / frames
        while cumulative[j + 1] < target:
            j += 1
        seg = cumulative[j + 1] - cumulative[j]
        u = 0.0 if seg < 1e-12 else (target - cumulative[j]) / seg
        a, b = j % m, (j + 1) % m
        samples.append((_lerp(dense_p[a], dense_p[b], u), _unit(_lerp(directions[a], directions[b], u))))
    return samples
