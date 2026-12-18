"""Furniture and fixture templates (bpy + bmesh).

Every builder works in the item's local Blender frame: origin at the base centre,
X = width, Y = depth (the front faces -Y, i.e. glTF +Z), Z = height. Parts are
grouped per material (one mesh with material slots per item) so identical items
share a single mesh datablock — exported as glTF mesh instances.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from .branching import TreeParams, grow
from .layout import flute_centres, spread
from .mesh import (
    PartBuilder,
    add_box,
    add_card,
    add_cushion,
    add_cylinder,
    add_sphere,
    add_sweep_rect,
    add_tiles,
    add_tube,
    box_project_uvs,
    merge_into,
)

#: Fixed materials the lamp builders use whatever the layout's shade slot says.
DIFFUSER = "MAT_diffuser__opal"
BULB = "MAT_bulb__warm"
#: LeafSet022 atlas (3 × 2 single leaves, stems at the bottom): (u0, v0, u1, v1) per leaf.
LEAF_RECTS = (
    (0.070, 0.539, 0.281, 0.965),
    (0.406, 0.539, 0.586, 0.965),
    (0.715, 0.539, 0.902, 0.965),
    (0.070, 0.039, 0.281, 0.477),
    (0.406, 0.039, 0.586, 0.477),
    (0.715, 0.039, 0.902, 0.477),
)

Size = tuple[float, float, float]


@dataclass
class LightSpec:
    """A practical light attached to an item (local position, Blender frame)."""

    kind: str  # POINT | SPOT
    local: tuple[float, float, float]
    power: float
    kelvin: float
    radius: float = 0.05
    spot_deg: float = 0.0
    #: Local direction the spot points to (Blender frame); None = straight down.
    direction: tuple[float, float, float] | None = None


@dataclass
class Template:
    parts: PartBuilder
    lights: list[LightSpec] = field(default_factory=list)


Builder = Callable[[Size, dict[str, str], dict[str, Any], float], Template]


def _light(item_params: dict[str, Any], default_power: float, default_k: float) -> tuple[float, float]:
    light = item_params.get("_light", {})
    return float(light.get("power", default_power)), float(light.get("kelvin", default_k))


# --- Primitives -----------------------------------------------------------------------------------


def box(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Plain or bevelled block; ``params.tiles = [length, width]`` lays jointed tiles over its top."""
    w, h, d = size
    pb = PartBuilder()
    tiles = params.get("tiles")
    if tiles:
        part = pb.bm(m["body"], keep_uv=True)
        tile_t = min(0.03, h / 3)
        import bmesh

        slab = bmesh.new()
        add_box(slab, (w, d, h - tile_t), (0, 0, (h - tile_t) / 2))
        box_project_uvs(slab)
        merge_into(part, slab)
        add_tiles(
            part,
            (-w / 2, w / 2, -d / 2, d / 2),
            h,
            (float(tiles[0]), float(tiles[1])),
            thickness=tile_t,
            bond=str(params.get("bond", "running")),
            seed=int(params.get("seed", 3)),
        )
        return Template(pb)
    add_box(pb.bm(m["body"]), (w, d, h), (0, 0, h / 2), bevel=float(params.get("bevel", 0.0)), segments=2)
    return Template(pb)


def cylinder(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    w, h, _ = size
    pb = PartBuilder()
    segments = int(params.get("segments", 32))
    bevel = float(params.get("bevel", 0.0))
    if bevel > 0:
        add_cylinder(pb.bm(m["body"]), w / 2, h - 2 * bevel, (0, 0, h / 2), segments=segments)
        add_cylinder(pb.bm(m["body"]), w / 2 - bevel, bevel, (0, 0, h - bevel / 2), segments=segments)
        add_cylinder(pb.bm(m["body"]), w / 2 - bevel, bevel, (0, 0, bevel / 2), segments=segments)
    else:
        add_cylinder(pb.bm(m["body"]), w / 2, h, (0, 0, h / 2), segments=segments)
    return Template(pb)


def sphere(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    w, h, d = size
    pb = PartBuilder()
    add_sphere(
        pb.bm(m["body"]), 0.5, (0, 0, h / 2), subdivisions=int(params.get("subdivisions", 2)), scale=(w, d, h)
    )
    return Template(pb)


# --- Seating --------------------------------------------------------------------------------------


def sofa(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Low sofa: timber plinth, upholstered frame, sagging seat cushions and leaning back cushions, all piped."""
    w, h, d = size
    pb = PartBuilder()
    body, base = m["body"], m.get("base", m["body"])
    plinth = 0.07
    arm = min(0.2, w * 0.1)
    seat_h = 0.42
    deck = seat_h - 0.15
    add_box(pb.bm(base), (w - 0.08, d - 0.08, plinth), (0, 0.01, plinth / 2), bevel=0.006, segments=2)
    add_box(pb.bm(body), (w, d, deck - plinth), (0, 0, plinth + (deck - plinth) / 2), bevel=0.035, segments=4)
    back_d = 0.2
    add_box(
        pb.bm(body),
        (w, back_d, h * 0.86 - plinth),
        (0, d / 2 - back_d / 2, plinth + (h * 0.86 - plinth) / 2),
        bevel=0.05,
        segments=4,
    )
    for sx in (-1, 1):
        add_box(
            pb.bm(body),
            (arm, d, h * 0.78 - plinth),
            (sx * (w / 2 - arm / 2), 0, plinth + (h * 0.78 - plinth) / 2),
            bevel=0.06,
            segments=4,
        )
    inner = w - 2 * arm
    cushions = max(1, round(inner / 0.9))
    seat_d = d - back_d - 0.03
    for cx in spread(cushions, inner):
        add_cushion(
            pb.bm(body),
            (inner / cushions - 0.012, seat_d, 0.16),
            (cx, -back_d / 2 - 0.01, deck + 0.08),
            sag=0.16,
        )
        add_cushion(
            pb.bm(body),
            (inner / cushions - 0.02, h - deck - 0.12, 0.17),
            (cx, d / 2 - back_d - 0.07, deck + 0.16 + (h - deck - 0.12) / 2),
            sag=0.05,
            puff=0.16,
            tilt_deg=80,
        )
    return Template(pb)


def armchair(size: Size, m: dict[str, str], params: dict[str, Any], ceiling: float) -> Template:
    return sofa(size, m, params, ceiling)


def lounge_chair(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Swivel lounge chair: disc base and stem (metal), a rounded tub shell and seat cushion."""
    w, h, d = size
    pb = PartBuilder()
    body, base = m["body"], m.get("base", m["body"])
    add_cylinder(pb.bm(base), w * 0.32, 0.02, (0, 0, 0.01), segments=32)
    add_cylinder(pb.bm(base), 0.035, 0.2, (0, 0, 0.12), segments=16)
    seat_z = 0.24
    add_cylinder(pb.bm(body), w / 2, 0.16, (0, 0, seat_z + 0.08), segments=40)
    # Back shell: a ring of bevelled blocks following the rear half of the seat.
    radius = w / 2 - 0.06
    for angle in range(30, 151, 20):
        a = math.radians(angle)
        cx, cy = math.cos(a) * radius, math.sin(a) * radius
        add_box(
            pb.bm(body),
            (0.24, 0.13, h - seat_z - 0.12),
            (cx, cy, seat_z + 0.12 + (h - seat_z - 0.12) / 2),
            bevel=0.05,
            segments=2,
        )
    add_cylinder(pb.bm(body), w / 2 - 0.08, 0.1, (0, -0.02, seat_z + 0.2), segments=32)
    del d
    return Template(pb)


def chair(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    w, h, d = size
    pb = PartBuilder()
    frame, seat = m["frame"], m.get("seat", m["frame"])
    leg = 0.035
    seat_h = 0.46
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_box(
                pb.bm(frame),
                (leg, leg, seat_h - 0.03),
                (sx * (w / 2 - leg), sy * (d / 2 - leg), (seat_h - 0.03) / 2),
            )
    add_box(pb.bm(frame), (w - 0.02, d - 0.02, 0.03), (0, 0, seat_h - 0.045), bevel=0.006)
    add_box(pb.bm(seat), (w - 0.06, d - 0.08, 0.05), (0, -0.02, seat_h + 0.005), bevel=0.02, segments=2)
    back_h = h - seat_h
    for sx in (-1, 1):
        add_box(pb.bm(frame), (leg, leg, back_h), (sx * (w / 2 - leg), d / 2 - leg, seat_h + back_h / 2))
    add_box(pb.bm(frame), (w - 0.04, 0.03, 0.16), (0, d / 2 - leg, h - 0.1), bevel=0.008)
    return Template(pb)


def stool(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    w, h, _ = size
    pb = PartBuilder()
    frame, seat = m["frame"], m.get("seat", m["frame"])
    add_cylinder(pb.bm(frame), w * 0.45, 0.015, (0, 0, 0.0075), segments=28)
    add_cylinder(pb.bm(frame), 0.025, h - 0.07, (0, 0, (h - 0.07) / 2), segments=12)
    ring_z = h * 0.38
    add_cylinder(pb.bm(frame), w * 0.38, 0.012, (0, 0, ring_z), segments=28)
    add_cylinder(pb.bm(seat), w / 2, 0.07, (0, 0, h - 0.035), segments=28)
    return Template(pb)


def banquette(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Built-in banquette: joinery base and back panel, piped seat and back cushions per bay."""
    w, h, d = size
    pb = PartBuilder()
    base, seat = m["base"], m.get("seat", m["base"])
    base_h = 0.3
    add_box(pb.bm(base), (w, d, base_h), (0, 0, base_h / 2), bevel=0.008, segments=2)
    add_box(pb.bm(base), (w - 0.02, 0.02, 0.06), (0, -d / 2 + 0.03, 0.03))  # recessed toe kick shadow
    back = 0.16
    add_box(
        pb.bm(base),
        (w, back, h - base_h),
        (0, d / 2 - back / 2, base_h + (h - base_h) / 2),
        bevel=0.008,
        segments=2,
    )
    bays = int(max(1, round(w / 1.0)))
    for cx in spread(bays, w - 0.04):
        add_cushion(
            pb.bm(seat),
            ((w - 0.04) / bays - 0.012, d - back - 0.04, 0.15),
            (cx, -back / 2, base_h + 0.075),
            sag=0.14,
        )
        add_cushion(
            pb.bm(seat),
            ((w - 0.04) / bays - 0.03, h - base_h - 0.22, 0.14),
            (cx, d / 2 - back - 0.07, base_h + 0.15 + (h - base_h - 0.22) / 2),
            sag=0.04,
            puff=0.15,
            tilt_deg=82,
        )
    return Template(pb)


def cantilever_bench(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Signature bench: a thick honed stone slab cantilevered from the wall on a concealed steel
    flat (seen only as a slim shadow gap at the wall), no legs. Front faces -Y, wall at +Y."""
    w, h, d = size
    pb = PartBuilder()
    stone, fixing = m["body"], m.get("fixing", m["body"])
    t = float(params.get("thickness", 0.11))
    add_box(pb.bm(stone), (w, d, t), (0, -0.01, h - t / 2), bevel=0.008, segments=3)
    add_box(pb.bm(fixing), (w * 0.86, 0.04, 0.012), (0, d / 2 - 0.0, h - t - 0.006))
    add_box(pb.bm(fixing), (w * 0.86, 0.006, t * 0.5), (0, d / 2 + 0.003, h - t * 0.5))
    return Template(pb)


def ribbed_vault(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Signature ceiling: a shallow elliptical vault spanning X, carried on timber ribs repeated
    along Y, with a timber ledge at each springing line hiding a linear glow strip that washes
    the vault. ``size`` = (span, rise, length); the item's base sits at the springing line."""
    w, rise, d = size
    pb = PartBuilder()
    ribs, shell = m["ribs"], m.get("shell", m["ribs"])
    ledge, glow = m.get("ledge", m["ribs"]), m.get("glow", m["ribs"])
    pitch = float(params.get("pitch", 0.4))
    rib_w = float(params.get("ribWidth", 0.05))
    rib_d = float(params.get("ribDepth", 0.16))
    n = 28
    half = w / 2 - 0.3

    def arch(k: int, extra: float = 0.0) -> tuple[tuple[float, float, float], tuple[float, float, float]]:
        a = math.pi * k / n
        x = -math.cos(a) * (half + extra)
        z = math.sin(a) * (rise + extra)
        nx, nz = -math.cos(a) / (half + extra), math.sin(a) / (rise + extra)
        length = math.hypot(nx, nz)
        return (x, 0.0, z), (nx / length, 0.0, nz / length)

    count = max(2, int(d / pitch) + 1)
    for y in spread(count, d - rib_w):
        pts, outs = [], []
        for k in range(n + 1):
            p, o = arch(k, rib_d)
            pts.append((p[0], y, p[2]))
            outs.append(o)
        add_sweep_rect(pb.bm(ribs), pts, outs, rib_w, rib_d, (0.0, 1.0, 0.0))
    # Vault skin resting on the ribs' extrados (closed, 3 cm thick, no light leaks for the bake).
    import bmesh

    skin = bmesh.new()
    rows = []
    for k in range(n + 1):
        p, o = arch(k, rib_d)
        rows.append((p, o))
    outer = [
        [skin.verts.new((p[0] + o[0] * 0.03, yy, p[2] + o[2] * 0.03)) for yy in (-d / 2, d / 2)]
        for p, o in rows
    ]
    inner = [[skin.verts.new((p[0], yy, p[2])) for yy in (-d / 2, d / 2)] for p, o in rows]
    for a, b in zip(range(n), range(1, n + 1), strict=True):
        skin.faces.new((inner[a][0], inner[b][0], inner[b][1], inner[a][1]))
        skin.faces.new((outer[a][1], outer[b][1], outer[b][0], outer[a][0]))
    for end in (0, 1):
        for a, b in zip(range(n), range(1, n + 1), strict=True):
            quad = (inner[a][end], outer[a][end], outer[b][end], inner[b][end])
            skin.faces.new(quad if end else tuple(reversed(quad)))
    bmesh.ops.recalc_face_normals(skin, faces=skin.faces)
    merge_into(pb.bm(shell), skin)
    # Springing ledges (timber fascia + shelf) with the hidden glow strip behind each fascia.
    for sx in (-1, 1):
        x_face = sx * (w / 2 - 0.3)
        add_box(pb.bm(ledge), (0.3, d, 0.03), (sx * (w / 2 - 0.15), 0, -0.015), bevel=0.003, segments=1)
        add_box(pb.bm(ledge), (0.03, d, 0.2), (x_face, 0, 0.07), bevel=0.004, segments=2)
        add_box(pb.bm(glow), (0.03, d - 0.1, 0.012), (sx * (w / 2 - 0.12), 0, 0.006))
    return Template(pb)


# --- Tables & joinery -----------------------------------------------------------------------------


def table(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    w, h, d = size
    pb = PartBuilder()
    top, legs = m["top"], m.get("legs", m["top"])
    thickness = 0.05 if params.get("base") == "pedestal" else 0.06
    style = params.get("base", "legs")
    if style == "pedestal":
        add_cylinder(pb.bm(top), w / 2, thickness, (0, 0, h - thickness / 2), segments=40)
        add_cylinder(pb.bm(legs), w * 0.28, 0.02, (0, 0, 0.01), segments=28)
        add_cylinder(pb.bm(legs), 0.03, h - thickness - 0.02, (0, 0, (h - thickness) / 2 + 0.01), segments=12)
        return Template(pb)
    add_box(pb.bm(top), (w, d, thickness), (0, 0, h - thickness / 2), bevel=0.012, segments=3)
    leg_h = h - thickness
    if style == "slab":
        for sx in (-1, 1):
            add_box(pb.bm(legs), (0.08, d * 0.72, leg_h), (sx * (w / 2 - 0.42), 0, leg_h / 2), bevel=0.01)
        add_box(pb.bm(legs), (w - 0.9, 0.06, 0.08), (0, 0, leg_h - 0.12), bevel=0.005)
    else:
        for sx in (-1, 1):
            for sy in (-1, 1):
                add_box(
                    pb.bm(legs),
                    (0.06, 0.06, leg_h),
                    (sx * (w / 2 - 0.1), sy * (d / 2 - 0.1), leg_h / 2),
                    bevel=0.008,
                )
    return Template(pb)


def credenza(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    w, h, d = size
    pb = PartBuilder()
    body, plinth = m["body"], m.get("plinth", m["body"])
    plinth_h = 0.08
    add_box(pb.bm(plinth), (w - 0.12, d - 0.1, plinth_h), (0, 0.03, plinth_h / 2))
    doors = max(2, round(w / 0.6))
    gap = 0.004
    door_w = w / doors
    for cx in spread(doors, w):
        add_box(
            pb.bm(body),
            (door_w - gap, d, h - plinth_h),
            (cx, 0, plinth_h + (h - plinth_h) / 2),
            bevel=0.003,
            segments=1,
        )
    add_box(pb.bm(body), (w + 0.01, d + 0.01, 0.025), (0, 0, h - 0.0125), bevel=0.004)
    return Template(pb)


def storage_wall(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Floor-to-ceiling joinery: a grid of flush doors with one open display niche."""
    w, h, d = size
    pb = PartBuilder()
    body, niche = m["body"], m.get("niche", m["body"])
    columns = max(3, round(w / 0.6))
    col_w = w / columns
    niche_cols = {columns // 2, columns // 2 + 1}
    split = h * 0.62
    gap = 0.005
    for index, cx in enumerate(spread(columns, w)):
        if index in niche_cols:
            add_box(pb.bm(body), (col_w - gap, d, 0.9), (cx, 0, 0.45), bevel=0.003, segments=1)
            add_box(
                pb.bm(body),
                (col_w - gap, d, h - split),
                (cx, 0, split + (h - split) / 2),
                bevel=0.003,
                segments=1,
            )
            continue
        add_box(pb.bm(body), (col_w - gap, d, split - gap), (cx, 0, split / 2), bevel=0.003, segments=1)
        add_box(
            pb.bm(body),
            (col_w - gap, d, h - split - gap),
            (cx, 0, split + (h - split) / 2),
            bevel=0.003,
            segments=1,
        )
    # Niche: back panel and shelves in the niche material.
    niche_x = sum(spread(columns, w)[i] for i in niche_cols) / len(niche_cols)
    niche_w = col_w * len(niche_cols)
    add_box(pb.bm(niche), (niche_w, 0.02, split - 0.9), (niche_x, d / 2 - 0.01, 0.9 + (split - 0.9) / 2))
    for z in (0.9, 0.9 + (split - 0.9) / 2):
        add_box(pb.bm(niche), (niche_w, d - 0.02, 0.025), (niche_x, 0.01, z + 0.0125))
    return Template(pb)


def island(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    w, h, d = size
    pb = PartBuilder()
    base, top = m["base"], m.get("top", m["base"])
    top_t = 0.05
    overhang = 0.3
    add_box(pb.bm(base), (w - 0.1, d - overhang, 0.08), (0, overhang / 2 + 0.03, 0.04))
    cabinet_h = h - top_t - 0.08
    doors = max(2, round(w / 0.6))
    for cx in spread(doors, w - 0.04):
        add_box(
            pb.bm(base),
            ((w - 0.04) / doors - 0.004, d - overhang, cabinet_h),
            (cx, overhang / 2, 0.08 + cabinet_h / 2),
            bevel=0.003,
            segments=1,
        )
    add_box(pb.bm(top), (w, d, top_t), (0, 0, h - top_t / 2), bevel=0.006, segments=2)
    return Template(pb)


def bar(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Bar counter: fluted front (half-round flutes), stone top and a foot rail."""
    w, h, d = size
    pb = PartBuilder()
    top, front, rail = m["top"], m.get("front", m["top"]), m.get("rail", m["top"])
    top_t = 0.06
    body_h = h - top_t
    add_box(pb.bm(front), (w - 0.04, d - 0.1, body_h), (0, 0.05, body_h / 2))
    pitch = float(params.get("flutePitch", 0.075))
    for cx in flute_centres(w - 0.06, pitch):
        add_cylinder(
            pb.bm(front), pitch / 2, body_h - 0.1, (cx, -d / 2 + 0.06, 0.05 + (body_h - 0.1) / 2), segments=10
        )
    add_box(pb.bm(top), (w, d + 0.04, top_t), (0, -0.02, h - top_t / 2), bevel=0.008, segments=2)
    add_cylinder(pb.bm(rail), 0.022, w - 0.2, (0, -d / 2 - 0.16, 0.22), segments=14, axis="X")
    for cx in spread(5, w - 0.4):
        add_box(pb.bm(rail), (0.02, 0.18, 0.02), (cx, -d / 2 - 0.08, 0.22))
    return Template(pb)


def back_bar(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Open bronze shelving with integrated linear lights and bottles."""
    w, h, d = size
    pb = PartBuilder()
    frame, bottles, glow = m["frame"], m.get("bottles", m["frame"]), m.get("glow", m["frame"])
    bays = max(2, round(w / 1.6))
    uprights = [-w / 2 + i * w / bays for i in range(bays + 1)]
    for x in uprights:
        add_box(pb.bm(frame), (0.04, d, h), (x, 0, h / 2))
    shelf_levels = [0.95, 1.45, 1.95, 2.45]
    add_box(pb.bm(frame), (w, d, 0.9), (0, 0, 0.45), bevel=0.004)  # closed base cupboard
    for z in shelf_levels:
        add_box(pb.bm(frame), (w, d, 0.025), (0, 0, z))
        add_box(pb.bm(glow), (w - 0.1, 0.02, 0.012), (0, -d / 2 + 0.05, z - 0.02))
    add_box(pb.bm(frame), (w, d, 0.04), (0, 0, h - 0.02))
    for level_index, z in enumerate(shelf_levels[:3]):
        positions = spread(int(w / 0.32), w - 0.3)
        for i, x in enumerate(positions):
            if (i + level_index) % 3 == 0:
                continue
            tall = 0.26 + 0.06 * ((i * 7 + level_index * 3) % 3)
            add_cylinder(pb.bm(bottles), 0.035, tall * 0.72, (x, 0.02, z + 0.0125 + tall * 0.36), segments=10)
            add_cylinder(pb.bm(bottles), 0.012, tall * 0.28, (x, 0.02, z + 0.0125 + tall * 0.86), segments=8)
    return Template(pb)


def column(size: Size, m: dict[str, str], params: dict[str, Any], ceiling: float) -> Template:
    w, h, _ = size
    pb = PartBuilder()
    shaft = m["body"]
    add_box(pb.bm(shaft), (w + 0.14, w + 0.14, 0.12), (0, 0, 0.06), bevel=0.01)
    add_cylinder(pb.bm(shaft), w / 2, h - 0.24, (0, 0, h / 2), segments=40)
    add_box(pb.bm(shaft), (w + 0.14, w + 0.14, 0.12), (0, 0, h - 0.06), bevel=0.01)
    return Template(pb)


def rug(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    w, h, d = size
    pb = PartBuilder()
    add_box(pb.bm(m["body"]), (w, d, h), (0, 0, h / 2), bevel=min(0.006, h / 2.5), segments=1)
    return Template(pb)


# --- Lighting -------------------------------------------------------------------------------------


def floor_lamp(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Reading lamp: weighted disc base and slim stem, an open frosted shade and a glowing bulb."""
    w, h, _ = size
    pb = PartBuilder()
    stem = m["stem"]
    add_cylinder(pb.bm(stem), w * 0.32, 0.022, (0, 0, 0.011), segments=40)
    add_cylinder(pb.bm(stem), w * 0.3, 0.006, (0, 0, 0.025), segments=40)
    add_cylinder(pb.bm(stem), 0.0095, h - 0.28, (0, 0, (h - 0.28) / 2 + 0.02), segments=12)
    shade_h = 0.3
    add_cylinder(
        pb.bm(DIFFUSER), w / 2, shade_h, (0, 0, h - shade_h / 2), segments=48, radius_top=w * 0.36, caps=False
    )
    add_cylinder(pb.bm(stem), w / 2 + 0.002, 0.008, (0, 0, h - shade_h + 0.004), segments=48, caps=False)
    add_sphere(pb.bm(BULB), 0.034, (0, 0, h - 0.17), subdivisions=2)
    add_cylinder(pb.bm(stem), 0.016, 0.03, (0, 0, h - 0.215), segments=12)
    power, kelvin = _light(params, 60, 2700)
    return Template(pb, [LightSpec("POINT", (0, 0, h - 0.17), power, kelvin, radius=0.035)])


def pendant_globe(size: Size, m: dict[str, str], params: dict[str, Any], ceiling: float) -> Template:
    """Opal glass globe with a bulb inside, a brass gallery, cable and ceiling rose."""
    w, h, _ = size
    pb = PartBuilder()
    cable = m.get("cable", m["shade"])
    add_sphere(pb.bm(DIFFUSER), w / 2, (0, 0, h / 2), subdivisions=3)
    add_sphere(pb.bm(BULB), min(0.04, w * 0.12), (0, 0, h / 2), subdivisions=2)
    add_cylinder(pb.bm(cable), w * 0.13, 0.05, (0, 0, h - 0.01), segments=24)
    drop = max(0.05, ceiling - h)
    add_cylinder(pb.bm(cable), 0.004, drop, (0, 0, h + drop / 2), segments=8)
    add_cylinder(pb.bm(cable), 0.055, 0.02, (0, 0, ceiling - 0.01), segments=24)
    power, kelvin = _light(params, 60, 2700)
    return Template(pb, [LightSpec("POINT", (0, 0, h / 2), power, kelvin, radius=min(0.04, w * 0.12))])


def pendant_linear(size: Size, m: dict[str, str], params: dict[str, Any], ceiling: float) -> Template:
    w, h, d = size
    pb = PartBuilder()
    body, diffuser = m["body"], m.get("diffuser", m["body"])
    add_box(pb.bm(body), (w, d, h), (0, 0, h / 2), bevel=0.006, segments=3)
    add_box(pb.bm(diffuser), (w - 0.04, d - 0.02, 0.006), (0, 0, -0.002))
    drop = max(0.05, ceiling - h)
    for sx in (-1, 1):
        add_cylinder(pb.bm(body), 0.002, drop, (sx * (w / 2 - 0.1), 0, h + drop / 2), segments=6)
        add_cylinder(pb.bm(body), 0.03, 0.015, (sx * (w / 2 - 0.1), 0, ceiling - 0.0075), segments=16)
    power, kelvin = _light(params, 50, 2700)
    return Template(pb, [LightSpec("SPOT", (0, 0, -0.02), power, kelvin, radius=0.05, spot_deg=120)])


def downlight(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Recessed downlight; ``position.y`` is the ceiling height (the trim hangs just below)."""
    w, h, _ = size
    pb = PartBuilder()
    trim = m["trim"]
    add_cylinder(pb.bm(trim), w / 2, 0.006, (0, 0, -0.003), segments=32)
    add_cylinder(pb.bm(trim), w / 2 - 0.012, 0.02, (0, 0, 0.004), segments=32, caps=False)
    add_cylinder(pb.bm(BULB), w / 2 - 0.022, 0.003, (0, 0, 0.012), segments=24)
    power, kelvin = _light(params, 35, 3000)
    del h
    return Template(pb, [LightSpec("SPOT", (0, 0, -0.03), power, kelvin, radius=0.03, spot_deg=70)])


def wall_light(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Wall sconce: metal back plate, an opal half-cylinder diffuser and a bulb behind it."""
    w, h, d = size
    pb = PartBuilder()
    body = m["body"]
    add_box(pb.bm(body), (w * 0.5, 0.012, h * 0.6), (0, d / 2 - 0.006, h / 2), bevel=0.003, segments=2)
    add_cylinder(pb.bm(DIFFUSER), w / 2, h, (0, d / 2 - w / 2 - 0.012, h / 2), segments=32)
    add_cylinder(pb.bm(body), w / 2 + 0.003, 0.01, (0, d / 2 - w / 2 - 0.012, h - 0.005), segments=32)
    add_cylinder(pb.bm(body), w / 2 + 0.003, 0.01, (0, d / 2 - w / 2 - 0.012, 0.005), segments=32)
    add_sphere(pb.bm(BULB), 0.025, (0, d / 2 - w / 2 - 0.012, h / 2), subdivisions=2)
    power, kelvin = _light(params, 25, 2700)
    return Template(pb, [LightSpec("POINT", (0, d / 2 - w / 2 - 0.012, h / 2), power, kelvin, radius=0.025)])


def cove_light(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    w, h, d = size
    pb = PartBuilder()
    add_box(pb.bm(m["body"]), (w, d, h), (0, 0, h / 2))
    return Template(pb)


# --- Decor ----------------------------------------------------------------------------------------


def vase(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    w, h, _ = size
    pb = PartBuilder()
    body = m["body"]
    add_cylinder(pb.bm(body), w * 0.32, h * 0.12, (0, 0, h * 0.06), segments=20, radius_top=w * 0.5)
    add_cylinder(pb.bm(body), w * 0.5, h * 0.5, (0, 0, h * 0.37), segments=20, radius_top=w * 0.36)
    add_cylinder(pb.bm(body), w * 0.36, h * 0.24, (0, 0, h * 0.74), segments=20, radius_top=w * 0.16)
    add_cylinder(pb.bm(body), w * 0.16, h * 0.14, (0, 0, h * 0.93), segments=20, radius_top=w * 0.2)
    return Template(pb)


def bowl(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    w, h, _ = size
    pb = PartBuilder()
    add_cylinder(pb.bm(m["body"]), w * 0.22, h * 0.25, (0, 0, h * 0.125), segments=24, radius_top=w * 0.38)
    add_cylinder(pb.bm(m["body"]), w * 0.38, h * 0.75, (0, 0, h * 0.625), segments=24, radius_top=w * 0.5)
    return Template(pb)


def books(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    w, h, d = size
    pb = PartBuilder()
    count = 4
    z = 0.0
    for i in range(count):
        t = h / count
        shrink = 0.92 + 0.08 * ((i * 5) % 3) / 2
        add_box(
            pb.bm(m["body"]), (w * shrink, d * shrink, t * 0.96), (0.01 * (i % 2), 0, z + t / 2), bevel=0.002
        )
        z += t
    return Template(pb)


def _foliage(
    pb: PartBuilder, bark: str, leaves: str, skeleton: Any, base_z: float, trunk_sides: int = 10
) -> None:
    """Skins a branching skeleton (tapered tubes) and attaches a leaf card at every leaf base."""
    sides_by_depth = (trunk_sides, 7, 5, 4)
    for branch in skeleton.branches:
        pts = [(x, y, z + base_z) for x, y, z in branch.points]
        sides = sides_by_depth[min(branch.depth, len(sides_by_depth) - 1)]
        add_tube(pb.bm(bark), pts, branch.radii, sides=sides, flare=0.35 if branch.depth == 0 else 0.0)
    part = pb.bm(leaves, keep_uv=True)
    for leaf in skeleton.leaves:
        rect = LEAF_RECTS[leaf.variant % len(LEAF_RECTS)]
        aspect = (rect[2] - rect[0]) / (rect[3] - rect[1])
        add_card(
            part,
            (leaf.base[0], leaf.base[1], leaf.base[2] + base_z),
            leaf.direction,
            leaf.normal,
            leaf.length,
            leaf.length * aspect * 1.15,
            rect,
        )


def plant(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Shrub or potted plant: several tapered stems branching into twigs with leaf cards."""
    w, h, d = size
    pb = PartBuilder()
    foliage = m["foliage"]
    has_pot = params.get("pot", True) and "pot" in m
    base = 0.0
    if has_pot:
        pot_h = min(0.5, h * 0.3)
        add_cylinder(pb.bm(m["pot"]), w * 0.3, pot_h, (0, 0, pot_h / 2), segments=40, radius_top=w * 0.34)
        add_cylinder(pb.bm(m["pot"]), w * 0.345, 0.03, (0, 0, pot_h - 0.015), segments=40)
        if "soil" in m:
            add_cylinder(pb.bm(m["soil"]), w * 0.32, 0.01, (0, 0, pot_h - 0.03), segments=40)
        base = pot_h - 0.03
    skeleton = grow(
        TreeParams(
            height=h - base,
            spread=min(w, d) if has_pot else max(w, d),
            seed=int(params.get("seed", 5)),
            levels=3,
            stems=int(params.get("stems", 3 if has_pot else 5)),
            trunk_radius=0.02 if has_pot else 0.03,
            children=(3, 4),
            leaves_per_twig=int(params.get("leaves", 14)),
            leaf_length=float(params.get("leafLength", 0.13)),
            gnarl=0.18,
            tropism=0.3,
            segments=(5, 4, 3, 3),
            min_radius=0.003,
        )
    )
    if not has_pot and d < w * 0.6:  # hedge-like planting: squash the canopy into the bed's depth
        ratio = d / w
        for branch in skeleton.branches:
            branch.points = [(x, y * ratio, z) for x, y, z in branch.points]
        for leaf in skeleton.leaves:
            leaf.base = (leaf.base[0], leaf.base[1] * ratio, leaf.base[2])
    _foliage(pb, _bark_for(m), foliage, skeleton, base, trunk_sides=6)
    return Template(pb)


def _bark_for(m: dict[str, str]) -> str:
    return m.get("trunk", m.get("stems", "MAT_bark__olive"))


def tree(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Olive tree: a gnarled, flared trunk splitting into leaders, branches and twigs, every twig
    carrying alpha-masked leaf cards (CC0 LeafSet022) attached at the twig's axis."""
    w, h, _ = size
    pb = PartBuilder()
    skeleton = grow(
        TreeParams(
            height=h,
            spread=w,
            seed=int(params.get("seed", 11)),
            levels=3,
            trunk_ratio=0.36,
            trunk_radius=0.1 * h / 4.2 + 0.04,
            leaders=int(params.get("leaders", 4)),
            children=(4, 5),
            leaves_per_twig=int(params.get("leaves", 26)),
            leaf_length=float(params.get("leafLength", 0.13)),
            gnarl=0.26,
            tropism=0.1,
        )
    )
    _foliage(pb, m["trunk"], m["canopy"], skeleton, 0.0)
    return Template(pb)


def artwork(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    w, h, d = size
    pb = PartBuilder()
    canvas, frame = m["canvas"], m.get("frame", m["canvas"])
    f = 0.03
    add_box(pb.bm(canvas), (w - 2 * f, d * 0.6, h - 2 * f), (0, 0.0, h / 2))
    for sx in (-1, 1):
        add_box(pb.bm(frame), (f, d, h), (sx * (w / 2 - f / 2), 0, h / 2))
    for sz in (0, 1):
        add_box(pb.bm(frame), (w - 2 * f, d, f), (0, 0, f / 2 + sz * (h - f)))
    return Template(pb)


def pool(size: Size, m: dict[str, str], params: dict[str, Any], _ceiling: float) -> Template:
    """Reflecting pool: a stone coping ring around a still water surface just below its top."""
    w, h, d = size
    pb = PartBuilder()
    coping, water = m["coping"], m["water"]
    c = 0.3
    add_box(pb.bm(coping), (w + 2 * c, c, h), (0, -(d / 2 + c / 2), h / 2), bevel=0.01)
    add_box(pb.bm(coping), (w + 2 * c, c, h), (0, d / 2 + c / 2, h / 2), bevel=0.01)
    add_box(pb.bm(coping), (c, d, h), (-(w / 2 + c / 2), 0, h / 2), bevel=0.01)
    add_box(pb.bm(coping), (c, d, h), (w / 2 + c / 2, 0, h / 2), bevel=0.01)
    add_box(pb.bm(water), (w, d, h - 0.03), (0, 0, (h - 0.03) / 2))
    return Template(pb)


BUILDERS: dict[str, Builder] = {
    "box": box,
    "cylinder": cylinder,
    "sphere": sphere,
    "sofa": sofa,
    "armchair": armchair,
    "lounge-chair": lounge_chair,
    "chair": chair,
    "stool": stool,
    "table": table,
    "credenza": credenza,
    "storage-wall": storage_wall,
    "island": island,
    "bar": bar,
    "back-bar": back_bar,
    "column": column,
    "banquette": banquette,
    "rug": rug,
    "floor-lamp": floor_lamp,
    "pendant-linear": pendant_linear,
    "pendant-globe": pendant_globe,
    "wall-light": wall_light,
    "vase": vase,
    "bowl": bowl,
    "books": books,
    "plant": plant,
    "tree": tree,
    "artwork": artwork,
    "cove-light": cove_light,
    "downlight": downlight,
    "pool": pool,
    "cantilever-bench": cantilever_bench,
    "ribbed-vault": ribbed_vault,
}

LIGHT_GROUPS = {
    "floor-lamp": "lamp",
    "pendant-globe": "pendant",
    "pendant-linear": "pendant",
    "downlight": "downlight",
    "wall-light": "wall",
}
