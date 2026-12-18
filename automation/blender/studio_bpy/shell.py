"""Room shells and the hero colonnade (bpy).

Walls are decomposed into solid panels around their openings (``geometry.wall_panels``)
instead of boolean cuts, so the result is clean, quad-based and deterministic.
All positions are computed in glTF space and converted with ``gltf_to_blender``.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import bpy

from .geometry import Opening, gltf_to_blender, opening_point, panel_box, wall_frame, wall_length, wall_panels
from .layout import ceiling_slabs, mullion_positions, portal_sequence
from .mesh import (
    _rect_minus,
    add_box,
    add_cushion,
    add_tiles,
    box_project_uvs,
    merge_into,
    mesh_object,
    new_bmesh,
)

Vec3 = tuple[float, float, float]


@dataclass
class DoorMarker:
    target: str
    location: Vec3  # Blender space


@dataclass
class WindowInfo:
    wall: str
    center: Vec3  # Blender space, inner face, mid-height
    width: float
    height: float
    normal: Vec3  # Blender space, pointing into the room


def _size_to_blender(size: Vec3) -> Vec3:
    """glTF (x, y, z) extents → Blender (x, y, z) extents."""
    return (size[0], size[2], size[1])


def _box_gltf(bm: Any, center: Vec3, size: Vec3, bevel: float = 0.0, segments: int = 1) -> None:
    add_box(bm, _size_to_blender(size), gltf_to_blender(center), bevel=bevel, segments=segments)


def _hole_blender(center: list[float], size: list[float]) -> tuple[float, float, float, float]:
    """glTF (x, z) centre and (x, z) size → Blender (x0, x1, y0, y1); Blender y = -glTF z."""
    cx, cz = float(center[0]), float(center[1])
    sw, sd = float(size[0]), float(size[1])
    return (cx - sw / 2, cx + sw / 2, -cz - sd / 2, -cz + sd / 2)


def _cut(
    rect: tuple[float, float, float, float], holes: list[tuple[float, float, float, float]]
) -> list[Any]:
    pieces = [rect]
    for hole in holes:
        pieces = [p for piece in pieces for p in _rect_minus(piece, hole)]
    return pieces


def _slab(bm: Any, piece: tuple[float, float, float, float], z0: float, z1: float) -> None:
    """Blender-space slab over (x0, x1, y0, y1) between heights z0 and z1, UVs in world metres."""
    x0, x1, y0, y1 = piece
    temp = new_bmesh()
    add_box(temp, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    box_project_uvs(temp)
    merge_into(bm, temp)


def build_room_shell(
    env_id: str, dims: dict[str, float], shell: dict[str, Any], layers: dict[str, Any], mat: Any, scoped: Any
) -> tuple[list[DoorMarker], list[WindowInfo]]:
    """Creates floor, walls (with openings), ceiling, window frames and glass.

    ``layers`` maps layer id → (collection, parent empty); ``mat(slot)`` resolves a
    material; ``scoped(name)`` adds the environment scope suffix.
    """
    width, depth, height = float(dims["width"]), float(dims["depth"]), float(dims["height"])
    t = float(shell.get("wallThickness", 0.25))
    floor_t = float(shell.get("floorThickness", 0.2))
    slots = shell.get("materials", {})

    def place(layer: str, name: str, bm: Any, material: Any, project: bool = True) -> bpy.types.Object:
        collection, parent = layers[layer]
        obj = mesh_object(
            scoped(name),
            bm,
            collection,
            material_slots=[material],
            mesh_name=scoped(name),
            project_uvs=project,
        )
        obj.parent = parent
        return obj

    pits = shell.get("pits", [])
    skylights = shell.get("skylights", [])
    floor_holes = [_hole_blender(p["center"], p["size"]) for p in pits]
    ceiling_holes = [_hole_blender(k["center"], k["size"]) for k in skylights]
    outer = (-(width / 2 + t), width / 2 + t, -(depth / 2 + t), depth / 2 + t)

    # Floor: slab (extends under the walls, cut around pits) plus jointed tiles or planks.
    pattern = shell.get("floorPattern")
    tile_t = 0.02 if pattern else 0.0
    bm = new_bmesh()
    for piece in _cut(outer, floor_holes):
        _slab(bm, piece, -tile_t - floor_t, -tile_t)
    if pattern:
        add_tiles(
            bm,
            (-width / 2, width / 2, -depth / 2, depth / 2),
            0.0,
            (float(pattern["module"][0]), float(pattern["module"][1])),
            thickness=tile_t,
            joint=float(pattern.get("joint", 0.003)),
            bond=str(pattern.get("bond", "running")),
            holes=floor_holes,
            seed=len(env_id),
        )
    floor_obj = place("floor", "floor", bm, mat(slots.get("floor", "floor")), project=False)
    del floor_obj
    # Ceiling slab, cut around skylights.
    bm = new_bmesh()
    for piece in _cut(outer, ceiling_holes):
        _slab(bm, piece, height, height + floor_t)
    place("ceiling", "ceiling", bm, mat(slots.get("ceiling", slots.get("walls", "walls"))), project=False)

    skylight_windows = _skylights(skylights, height, layers, mat, scoped)
    for pit in pits:
        _pit(pit, layers, mat, scoped)

    doors: list[DoorMarker] = []
    windows: list[WindowInfo] = []
    by_wall: dict[str, list[dict[str, Any]]] = {}
    for opening in shell.get("openings", []):
        by_wall.setdefault(opening["wall"], []).append(opening)

    frame_bm = new_bmesh()
    glass_bm = new_bmesh()
    for wall in ("north", "south", "east", "west"):
        length = wall_length(wall, width, depth, t)
        openings = [
            Opening(float(o["center"]), float(o["width"]), float(o.get("sill", 0.0)), float(o["head"]))
            for o in by_wall.get(wall, [])
        ]
        bm = new_bmesh()
        for panel in wall_panels(length, height, openings):
            center, size = panel_box(wall, panel, width, depth, t)
            _box_gltf(bm, center, size)
        place("walls", f"wall-{wall}", bm, mat(slots.get("walls", "walls")))
        origin, u_axis, normal = wall_frame(wall, width, depth, t)
        for spec, opening in zip(by_wall.get(wall, []), openings, strict=True):
            mid = (opening.sill + opening.head) / 2
            inner = opening_point(wall, opening, width, depth, t, mid)
            if spec.get("type") == "door":
                centre_line = (
                    origin[0] + u_axis[0] * opening.center,
                    1.2,
                    origin[2] + u_axis[2] * opening.center,
                )
                doors.append(DoorMarker(spec["target"], gltf_to_blender(centre_line)))
                _door_reveal(frame_bm, wall, opening, width, depth, t)
                continue
            windows.append(
                WindowInfo(
                    wall,
                    gltf_to_blender(inner),
                    opening.width,
                    opening.head - opening.sill,
                    gltf_to_blender(normal),
                )
            )
            _window_frame(frame_bm, glass_bm, wall, opening, int(spec.get("panes", 1)), width, depth, t)
    place("structure", "window-frames", frame_bm, mat(slots.get("frames", "metal")))
    place("structure", "glazing", glass_bm, mat("glass"))
    _trims(shell, by_wall, width, depth, height, t, layers, mat, scoped)
    return doors, windows + skylight_windows


def _along(wall: str, u: float, v: float, offset_n: float, width: float, depth: float, t: float) -> Vec3:
    """glTF point at wall coordinate u (along), height v, offset along the inward normal from the wall centre line."""
    origin, u_axis, normal = wall_frame(wall, width, depth, t)
    return (
        origin[0] + u_axis[0] * u + normal[0] * offset_n,
        v,
        origin[2] + u_axis[2] * u + normal[2] * offset_n,
    )


def _wall_box(
    bm: Any,
    wall: str,
    u: float,
    v: float,
    n: float,
    du: float,
    dv: float,
    dn: float,
    width: float,
    depth: float,
    t: float,
    bevel: float = 0.003,
) -> None:
    """Box centred at wall coordinates (u, v, n) with extents (du along, dv up, dn through the wall)."""
    center = _along(wall, u, v, n, width, depth, t)
    along_x = wall in ("north", "south")
    size = (du, dv, dn) if along_x else (dn, dv, du)
    _box_gltf(bm, center, size, bevel=bevel)


def _window_frame(
    frame_bm: Any,
    glass_bm: Any,
    wall: str,
    opening: Opening,
    panes: int,
    width: float,
    depth: float,
    t: float,
) -> None:
    f = 0.05  # frame face width
    fd = 0.08  # frame depth
    h = opening.head - opening.sill
    mid_v = opening.sill + h / 2
    # Perimeter frame.
    _wall_box(frame_bm, wall, opening.start + f / 2, mid_v, 0.0, f, h, fd, width, depth, t)
    _wall_box(frame_bm, wall, opening.end - f / 2, mid_v, 0.0, f, h, fd, width, depth, t)
    _wall_box(
        frame_bm,
        wall,
        opening.center,
        opening.head - f / 2,
        0.0,
        opening.width - 2 * f,
        f,
        fd,
        width,
        depth,
        t,
    )
    _wall_box(
        frame_bm,
        wall,
        opening.center,
        opening.sill + f / 2,
        0.0,
        opening.width - 2 * f,
        f,
        fd,
        width,
        depth,
        t,
    )
    for m in mullion_positions(opening.width, panes):
        _wall_box(frame_bm, wall, opening.center + m, mid_v, 0.0, f * 0.8, h - 2 * f, fd, width, depth, t)
    # Single glass pane per opening (thin box), slightly behind the frame centre.
    _wall_box(
        glass_bm, wall, opening.center, mid_v, -0.01, opening.width - 2 * f, h - 2 * f, 0.012, width, depth, t
    )
    # Interior sill / reveal lining.
    if opening.sill > 0.05:
        _wall_box(
            frame_bm,
            wall,
            opening.center,
            opening.sill - 0.015,
            t / 2 - 0.02,
            opening.width + 0.04,
            0.03,
            t * 0.6,
            width,
            depth,
            t,
        )


def _door_reveal(frame_bm: Any, wall: str, opening: Opening, width: float, depth: float, t: float) -> None:
    """Slim metal lining on the jambs and head of a doorway (no leaf: rooms connect openly)."""
    lining = 0.02
    h = opening.head - opening.sill
    _wall_box(
        frame_bm,
        wall,
        opening.start + lining / 2,
        opening.sill + h / 2,
        0.0,
        lining,
        h,
        t + 0.01,
        width,
        depth,
        t,
    )
    _wall_box(
        frame_bm,
        wall,
        opening.end - lining / 2,
        opening.sill + h / 2,
        0.0,
        lining,
        h,
        t + 0.01,
        width,
        depth,
        t,
    )
    _wall_box(
        frame_bm,
        wall,
        opening.center,
        opening.head - lining / 2,
        0.0,
        opening.width,
        lining,
        t + 0.01,
        width,
        depth,
        t,
    )


def build_colonnade(
    portals: dict[str, Any], layers: dict[str, Any], mat: Any, scoped: Any
) -> list[dict[str, Any]]:
    """Hero portal sequence: nested travertine apertures, roof slabs with skylight slots.

    Returns uplight specs [{"id", "location" (Blender), "power", "kelvin"}].
    """
    frames = portal_sequence(portals)
    layer = portals.get("layer", "structure")
    frame_mat = mat(portals.get("materials", {}).get("frame", "stone"))
    collection, parent = layers[layer]
    for frame in frames:
        bm = new_bmesh()
        _ring(bm, frame.outer_w, frame.outer_h, frame.aperture_w, frame.aperture_h, frame.z, frame.depth)
        if frame.nested:
            nw, nh, nd = frame.nested
            _ring(bm, frame.aperture_w + 0.02, frame.aperture_h + 0.01, nw, nh, frame.z, nd)
        obj = mesh_object(
            scoped(f"portal-{frame.index + 1:02d}"),
            bm,
            collection,
            material_slots=[frame_mat],
            mesh_name=scoped(f"portal-{frame.index + 1:02d}"),
        )
        obj.parent = parent

    ceiling = portals.get("ceiling")
    if ceiling:
        c_collection, c_parent = layers[ceiling.get("layer", "ceiling")]
        bm = new_bmesh()
        y, thickness = float(ceiling["y"]), float(ceiling["thickness"])
        width = frames[0].outer_w + 0.6
        for near, far in ceiling_slabs(frames, float(ceiling.get("gap", 0.8)), ceiling.get("startZ")):
            _box_gltf(bm, (0.0, y + thickness / 2, (near + far) / 2), (width, thickness, near - far))
        obj = mesh_object(
            scoped("roof"),
            bm,
            c_collection,
            material_slots=[mat(ceiling.get("slot", "stone"))],
            mesh_name=scoped("roof"),
        )
        obj.parent = c_parent

    uplights: list[dict[str, Any]] = []
    up = portals.get("uplights")
    if up:
        every = max(1, int(up.get("every", 3)))
        for frame in frames[::every]:
            for side, sx in (("west", -1), ("east", 1)):
                x = sx * (frame.aperture_w / 2 + (frame.outer_w - frame.aperture_w) / 4)
                uplights.append(
                    {
                        "id": f"portal-{frame.index + 1:02d}-{side}",
                        "location": gltf_to_blender((x, 0.05, frame.z + frame.depth / 2 + 0.25)),
                        "power": float(up.get("power", 60)),
                        "kelvin": float(up.get("kelvin", 2900)),
                    }
                )
    return uplights


def _ring(
    bm: Any, outer_w: float, outer_h: float, inner_w: float, inner_h: float, z: float, depth: float
) -> None:
    """Rectangular aperture from the floor: two jambs and a lintel (glTF z = ring centre)."""
    half_o, half_i = outer_w / 2, inner_w / 2
    jamb = half_o - half_i
    for sx in (-1, 1):
        _box_gltf(bm, (sx * (half_i + jamb / 2), outer_h / 2, z), (jamb, outer_h, depth), bevel=0.004)
    _box_gltf(
        bm, (0.0, inner_h + (outer_h - inner_h) / 2, z), (inner_w, outer_h - inner_h, depth), bevel=0.004
    )


# --- Trims, skylights and pits ----------------------------------------------------------------------


def _trims(
    shell: dict[str, Any],
    by_wall: dict[str, list[dict[str, Any]]],
    width: float,
    depth: float,
    height: float,
    t: float,
    layers: dict[str, Any],
    mat: Any,
    scoped: Any,
) -> None:
    """Profiled skirting (board + bevelled cap) and a stepped ceiling cove along every wall,
    interrupted by doors and low or tall openings."""
    slots = shell.get("materials", {})
    skirting_slot = shell.get("skirting")
    cove_slot = shell.get("cove")
    if not skirting_slot and not cove_slot:
        return
    skirting_bm = new_bmesh()
    cove_bm = new_bmesh()
    inner = t / 2
    for wall in ("north", "south", "east", "west"):
        half = (width if wall in ("north", "south") else depth) / 2
        openings = by_wall.get(wall, [])
        low = sorted(
            (float(o["center"]) - float(o["width"]) / 2, float(o["center"]) + float(o["width"]) / 2)
            for o in openings
            if float(o.get("sill", 0.0)) < 0.15
        )
        high = sorted(
            (float(o["center"]) - float(o["width"]) / 2, float(o["center"]) + float(o["width"]) / 2)
            for o in openings
            if float(o["head"]) > height - 0.12
        )
        for runs, bm, kind in ((low, skirting_bm, "skirting"), (high, cove_bm, "cove")):
            if (kind == "skirting" and not skirting_slot) or (kind == "cove" and not cove_slot):
                continue
            cursor = -half
            spans = []
            for a, b in runs:
                if a - cursor > 0.05:
                    spans.append((cursor, a))
                cursor = max(cursor, b)
            if half - cursor > 0.05:
                spans.append((cursor, half))
            for a, b in spans:
                u, du = (a + b) / 2, b - a
                if kind == "skirting":
                    _wall_box(bm, wall, u, 0.05, inner + 0.006, du, 0.1, 0.012, width, depth, t, bevel=0.002)
                    _wall_box(
                        bm, wall, u, 0.108, inner + 0.008, du, 0.016, 0.016, width, depth, t, bevel=0.004
                    )
                else:
                    _wall_box(
                        bm, wall, u, height - 0.03, inner + 0.03, du, 0.06, 0.06, width, depth, t, bevel=0.012
                    )
                    _wall_box(
                        bm,
                        wall,
                        u,
                        height - 0.075,
                        inner + 0.012,
                        du,
                        0.03,
                        0.024,
                        width,
                        depth,
                        t,
                        bevel=0.006,
                    )
    if skirting_slot:
        place_obj(layers, "walls", scoped("skirting"), skirting_bm, mat(skirting_slot))
    if cove_slot:
        place_obj(layers, "ceiling", scoped("cove"), cove_bm, mat(cove_slot or slots.get("walls", "walls")))


def place_obj(layers: dict[str, Any], layer: str, name: str, bm: Any, material: Any) -> bpy.types.Object:
    collection, parent = layers[layer]
    obj = mesh_object(name, bm, collection, material_slots=[material], mesh_name=name)
    obj.parent = parent
    return obj


def _skylights(
    skylights: list[dict[str, Any]], height: float, layers: dict[str, Any], mat: Any, scoped: Any
) -> list[WindowInfo]:
    """Light-wells: a travertine-lined shaft through the ceiling, glazed at the top."""
    windows: list[WindowInfo] = []
    for index, sky in enumerate(skylights):
        cx, cz = (float(v) for v in sky["center"])
        sw, sd = (float(v) for v in sky["size"])
        well = float(sky.get("depth", 1.2))
        lining = 0.05
        reveal = new_bmesh()
        top = height + well
        mid = (height + top) / 2
        for sx in (-1, 1):
            _box_gltf(
                reveal,
                (cx + sx * (sw / 2 + lining / 2), mid, cz),
                (lining, well + 0.2, sd + 2 * lining),
                bevel=0.003,
            )
        for sz in (-1, 1):
            _box_gltf(
                reveal, (cx, mid, cz + sz * (sd / 2 + lining / 2)), (sw, well + 0.2, lining), bevel=0.003
            )
        place_obj(
            layers, "ceiling", scoped(f"light-well-{index + 1}"), reveal, mat(sky.get("material", "paving"))
        )
        frame = new_bmesh()
        for sx in (-1, 1):
            _box_gltf(frame, (cx + sx * (sw / 2 - 0.03), top - 0.04, cz), (0.06, 0.08, sd), bevel=0.003)
        for sz in (-1, 1):
            _box_gltf(
                frame, (cx, top - 0.04, cz + sz * (sd / 2 - 0.03)), (sw - 0.12, 0.08, 0.06), bevel=0.003
            )
        place_obj(
            layers,
            "structure",
            scoped(f"light-well-{index + 1}-frame"),
            frame,
            mat(sky.get("frame", "metal")),
        )
        glass = new_bmesh()
        _box_gltf(glass, (cx, top - 0.01, cz), (sw - 0.1, 0.012, sd - 0.1))
        place_obj(layers, "structure", scoped(f"light-well-{index + 1}-glass"), glass, mat("glass"))
        side = max(sw, sd)
        windows.append(
            WindowInfo("ceiling", gltf_to_blender((cx, top - 0.05, cz)), side, side, (0.0, 0.0, -1.0))
        )
    return windows


def _pit(pit: dict[str, Any], layers: dict[str, Any], mat: Any, scoped: Any) -> None:
    """Sunken conversation pit: stone walls and steps, a built-in bench on three sides with backlit
    onyx bodies and piped cushions, and steps on the open side. glTF centre (x, z), size (x, z).
    Only the bench bodies are onyx, so the glow reads as lit stone against unlit stone edges."""
    cx, cz = (float(v) for v in pit["center"])
    pw, pd = (float(v) for v in pit["size"])
    depth = float(pit.get("depth", 0.8))
    m = pit.get("materials", {})
    lining = mat(m.get("lining", "onyx"))
    structure = mat(m.get("walls", m.get("floor", "floor")))
    seat_mat = mat(m.get("seat", "upholstery"))
    floor_mat = mat(m.get("floor", "floor"))
    glow = mat(m.get("glow", "light"))
    open_side = pit.get("open", "east")
    floor_bm = new_bmesh()
    _box_gltf(floor_bm, (cx, -depth - 0.1, cz), (pw, 0.2, pd))
    place_obj(layers, "floor", scoped("pit-floor"), floor_bm, floor_mat)
    walls = new_bmesh()
    w_t = 0.04
    _box_gltf(walls, (cx - pw / 2 + w_t / 2, -depth / 2, cz), (w_t, depth, pd))
    _box_gltf(walls, (cx + pw / 2 - w_t / 2, -depth / 2, cz), (w_t, depth, pd))
    _box_gltf(walls, (cx, -depth / 2, cz - pd / 2 + w_t / 2), (pw - 2 * w_t, depth, w_t))
    _box_gltf(walls, (cx, -depth / 2, cz + pd / 2 - w_t / 2), (pw - 2 * w_t, depth, w_t))
    # Bench bodies (onyx fronts) along every side except the open one.
    seat_h = 0.4
    bench_d = 0.55
    sides = {
        "west": ((cx - pw / 2 + w_t + bench_d / 2, cz), (bench_d, pd - 2 * w_t), (1.0, 0.0)),
        "east": ((cx + pw / 2 - w_t - bench_d / 2, cz), (bench_d, pd - 2 * w_t), (-1.0, 0.0)),
        "north": ((cx, cz - pd / 2 + w_t + bench_d / 2), (pw - 2 * w_t - 2 * bench_d, bench_d), (0.0, 1.0)),
        "south": ((cx, cz + pd / 2 - w_t - bench_d / 2), (pw - 2 * w_t - 2 * bench_d, bench_d), (0.0, -1.0)),
    }
    cushions = new_bmesh()
    glow_bm = new_bmesh()
    benches = new_bmesh()
    for side, ((bx, bz), (sx, sz), (nx, nz)) in sides.items():
        if side == open_side:
            continue
        _box_gltf(benches, (bx, -depth + (seat_h - 0.12) / 2, bz), (sx, seat_h - 0.12, sz), bevel=0.004)
        # Hidden LED line under the seat's front lip, washing the onyx below.
        lip_x = bx + nx * (sx / 2 - 0.03) if nx else bx
        lip_z = bz + nz * (sz / 2 - 0.03) if nz else bz
        _box_gltf(
            glow_bm,
            (lip_x, -depth + seat_h - 0.13, lip_z),
            (sx if not nx else 0.01, 0.01, sz if not nz else 0.01),
        )
        # Seat cushion and a back cushion against the pit wall (Blender frame, cushions are x × y × z).
        seat_center = gltf_to_blender((bx, -depth + seat_h - 0.05, bz))
        length = sz if nx else sx
        if nx:
            _cushion_rotated(cushions, seat_center, (length - 0.02, bench_d - 0.02, 0.12), 90.0)
        else:
            _cushion_rotated(cushions, seat_center, (length - 0.02, bench_d - 0.02, 0.12), 0.0)
        back_center = gltf_to_blender(
            (bx - nx * (bench_d / 2 - 0.08), -depth + seat_h + 0.18, bz - nz * (bench_d / 2 - 0.08))
        )
        heading = 90.0 if nx else 0.0
        _cushion_rotated(cushions, back_center, (length - 0.04, 0.34, 0.14), heading, tilt=80.0 * (nx or nz))
    # Steps on the open side.
    if open_side in ("east", "west"):
        sx_sign = 1.0 if open_side == "east" else -1.0
        for k, top in enumerate((-depth / 3, -2 * depth / 3)):
            run = 0.32
            x = cx + sx_sign * (pw / 2 - w_t - run / 2 - k * run)
            _box_gltf(
                walls, (x, (top - depth) / 2, cz), (run, depth + top, min(1.4, pd - 2 * bench_d)), bevel=0.004
            )
    place_obj(layers, "floor", scoped("pit-walls"), walls, structure)
    place_obj(layers, "furniture", scoped("pit-benches"), benches, lining)
    place_obj(layers, "furniture", scoped("pit-cushions"), cushions, seat_mat)
    place_obj(layers, "furniture", scoped("pit-glow"), glow_bm, glow)


def _cushion_rotated(bm: Any, center: Vec3, size: Vec3, heading_deg: float, tilt: float = 0.0) -> None:
    import math

    import bmesh
    from mathutils import Matrix, Vector

    temp = new_bmesh()
    add_cushion(temp, size, (0.0, 0.0, 0.0), sag=0.12, tilt_deg=tilt)
    if heading_deg:
        bmesh.ops.rotate(
            temp, verts=temp.verts, cent=Vector(), matrix=Matrix.Rotation(math.radians(heading_deg), 3, "Z")
        )
    bmesh.ops.translate(temp, vec=Vector(center), verts=temp.verts)
    merge_into(bm, temp)
