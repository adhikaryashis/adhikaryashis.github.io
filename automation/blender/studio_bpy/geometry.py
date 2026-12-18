"""Pure layout math (no bpy): coordinate conversion, wall panels around openings,
portal frames and equirectangular sun alignment."""

from __future__ import annotations

import math
from dataclasses import dataclass

Vec3 = tuple[float, float, float]

WALLS = ("north", "south", "east", "west")


def gltf_to_blender(v: Vec3) -> Vec3:
    """glTF / web coordinates (Y up, -Z forward) → Blender (Z up)."""
    x, y, z = v
    return (x, -z, y)


def blender_to_gltf(v: Vec3) -> Vec3:
    x, y, z = v
    return (x, z, -y)


@dataclass(frozen=True)
class Opening:
    """An opening in a wall. ``center`` is measured along the wall from its midpoint (metres)."""

    center: float
    width: float
    sill: float
    head: float

    @property
    def start(self) -> float:
        return self.center - self.width / 2

    @property
    def end(self) -> float:
        return self.center + self.width / 2


@dataclass(frozen=True)
class Panel:
    """Axis-aligned wall panel in wall space: u along the wall (centred), v = height."""

    u0: float
    u1: float
    v0: float
    v1: float

    @property
    def width(self) -> float:
        return self.u1 - self.u0

    @property
    def height(self) -> float:
        return self.v1 - self.v0


def wall_panels(length: float, height: float, openings: list[Opening], min_size: float = 1e-3) -> list[Panel]:
    """Decomposes a wall into solid rectangular panels around its openings.

    No booleans: piers between openings run full height; each opening gets a
    panel below its sill and above its head. Overlapping or out-of-range openings raise.
    """
    if length <= 0 or height <= 0:
        raise ValueError("Wall length and height must be positive")
    half = length / 2
    ordered = sorted(openings, key=lambda o: o.start)
    for opening in ordered:
        if opening.width <= 0 or opening.head <= opening.sill:
            raise ValueError(f"Invalid opening {opening}")
        if opening.start < -half - 1e-9 or opening.end > half + 1e-9:
            raise ValueError(f"Opening {opening} exceeds the wall length {length}")
        if opening.sill < 0 or opening.head > height + 1e-9:
            raise ValueError(f"Opening {opening} exceeds the wall height {height}")
    for a, b in zip(ordered, ordered[1:], strict=False):
        if b.start < a.end - 1e-9:
            raise ValueError(f"Openings overlap: {a} and {b}")

    panels: list[Panel] = []
    cursor = -half
    for opening in ordered:
        if opening.start - cursor > min_size:
            panels.append(Panel(cursor, opening.start, 0.0, height))
        if opening.sill > min_size:
            panels.append(Panel(opening.start, opening.end, 0.0, opening.sill))
        if height - opening.head > min_size:
            panels.append(Panel(opening.start, opening.end, opening.head, height))
        cursor = opening.end
    if half - cursor > min_size:
        panels.append(Panel(cursor, half, 0.0, height))
    return panels


def wall_frame(wall: str, width: float, depth: float, thickness: float) -> tuple[Vec3, Vec3, Vec3]:
    """Returns (origin, u_axis, normal) of a wall in glTF space for a room centred on the origin.

    ``origin`` is the wall's centre line at floor level; ``u_axis`` runs along the
    wall; ``normal`` points into the room.
    """
    if wall == "north":
        return (0.0, 0.0, -(depth / 2 + thickness / 2)), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0)
    if wall == "south":
        return (0.0, 0.0, depth / 2 + thickness / 2), (-1.0, 0.0, 0.0), (0.0, 0.0, -1.0)
    if wall == "east":
        return (width / 2 + thickness / 2, 0.0, 0.0), (0.0, 0.0, 1.0), (-1.0, 0.0, 0.0)
    if wall == "west":
        return (-(width / 2 + thickness / 2), 0.0, 0.0), (0.0, 0.0, -1.0), (1.0, 0.0, 0.0)
    raise ValueError(f"Unknown wall '{wall}'")


def wall_length(wall: str, width: float, depth: float, thickness: float) -> float:
    """Walls overlap at the corners: north/south span the full outer width."""
    if wall in ("north", "south"):
        return width + 2 * thickness
    if wall in ("east", "west"):
        return depth
    raise ValueError(f"Unknown wall '{wall}'")


def panel_box(wall: str, panel: Panel, width: float, depth: float, thickness: float) -> tuple[Vec3, Vec3]:
    """Centre and size (glTF space) of a wall panel box."""
    origin, u_axis, _ = wall_frame(wall, width, depth, thickness)
    u_mid = (panel.u0 + panel.u1) / 2
    center = (
        origin[0] + u_axis[0] * u_mid,
        panel.v0 + panel.height / 2,
        origin[2] + u_axis[2] * u_mid,
    )
    along_x = abs(u_axis[0]) > 0.5
    size = (panel.width, panel.height, thickness) if along_x else (thickness, panel.height, panel.width)
    return center, size


def opening_point(
    wall: str, opening: Opening, width: float, depth: float, thickness: float, height: float
) -> Vec3:
    """Centre point (glTF) of an opening, at ``height`` above the floor, on the wall's inner face."""
    origin, u_axis, normal = wall_frame(wall, width, depth, thickness)
    return (
        origin[0] + u_axis[0] * opening.center + normal[0] * thickness / 2,
        height,
        origin[2] + u_axis[2] * opening.center + normal[2] * thickness / 2,
    )


def portal_ring(
    outer_w: float, outer_h: float, inner_w: float, inner_h: float
) -> list[tuple[float, float, float, float]]:
    """A rectangular portal (aperture from the floor): returns (x0, x1, y0, y1) pieces — two jambs and a lintel."""
    if inner_w >= outer_w or inner_h >= outer_h:
        raise ValueError("Aperture must be smaller than the portal")
    half_o, half_i = outer_w / 2, inner_w / 2
    return [
        (-half_o, -half_i, 0.0, outer_h),
        (half_i, half_o, 0.0, outer_h),
        (-half_i, half_i, inner_h, outer_h),
    ]


def look_at_direction(position: Vec3, target: Vec3) -> Vec3:
    d = (target[0] - position[0], target[1] - position[1], target[2] - position[2])
    length = math.sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2)
    if length < 1e-9:
        raise ValueError("Camera position and target coincide")
    return (d[0] / length, d[1] / length, d[2] / length)


# --- Equirectangular helpers (Blender world convention) ---------------------------------


def equirect_uv_to_direction(u: float, v: float) -> Vec3:
    """Blender equirectangular lookup inverse: u,v in [0,1] → unit direction (Blender, Z up)."""
    phi = (u - 0.5) * 2 * math.pi  # atan2(y, -x)
    theta = (v - 0.5) * math.pi  # elevation
    x = -math.cos(theta) * math.cos(phi)
    y = math.cos(theta) * math.sin(phi)
    z = math.sin(theta)
    return (x, y, z)


def direction_to_equirect_uv(d: Vec3) -> tuple[float, float]:
    x, y, z = d
    u = math.atan2(y, -x) / (2 * math.pi) + 0.5
    v = math.atan2(z, math.hypot(x, y)) / math.pi + 0.5
    return (u, v)


def bearing_to_blender_direction(bearing_deg: float, elevation_deg: float) -> Vec3:
    """Direction towards the sun. Bearing 0 = glTF -Z (Blender +Y), 90 = +X."""
    b, e = math.radians(bearing_deg), math.radians(elevation_deg)
    return (math.sin(b) * math.cos(e), math.cos(b) * math.cos(e), math.sin(e))


def world_rotation_for_sun(hdri_sun_uv: tuple[float, float], bearing_deg: float) -> float:
    """Z rotation (radians) for the world Mapping node that moves the HDRI sun to ``bearing_deg``.

    The Mapping node rotates lookup vectors: lookup = Rz(θ)·dir, so the sun appears at
    dir = Rz(-θ)·sun_hdri. In azimuth terms φ_dir = φ_sun − θ ⇒ θ = φ_sun − φ_desired.
    """
    phi_sun = math.atan2(*_yx(equirect_uv_to_direction(*hdri_sun_uv)))
    desired = bearing_to_blender_direction(bearing_deg, 0.0)
    phi_desired = math.atan2(desired[1], desired[0])
    theta = phi_sun - phi_desired
    return math.atan2(math.sin(theta), math.cos(theta))


def _yx(d: Vec3) -> tuple[float, float]:
    return (d[1], d[0])
