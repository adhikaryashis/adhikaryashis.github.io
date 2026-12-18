"""Mesh construction helpers (bpy + bmesh).

All geometry is built in Blender space (Z up, metres). UVs are world-metre box
projections (1 UV unit = 1 m) so library materials tile at their physical size via a
Mapping node (exported as KHR_texture_transform) and can be swapped at runtime.
"""

from __future__ import annotations

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

Vec3 = tuple[float, float, float]


def new_bmesh() -> bmesh.types.BMesh:
    return bmesh.new()


def add_box(
    bm: bmesh.types.BMesh, size: Vec3, center: Vec3 = (0.0, 0.0, 0.0), bevel: float = 0.0, segments: int = 2
) -> None:
    """Adds an axis-aligned box (Blender X, Y, Z extents) with optional bevelled edges."""
    sx, sy, sz = (max(1e-4, s) for s in size)
    temp = bmesh.new()
    bmesh.ops.create_cube(temp, size=1.0)
    bmesh.ops.scale(temp, vec=Vector((sx, sy, sz)), verts=temp.verts)
    if bevel > 0:
        width = min(bevel, sx / 2 - 1e-4, sy / 2 - 1e-4, sz / 2 - 1e-4)
        if width > 1e-4:
            bmesh.ops.bevel(
                temp,
                geom=list(temp.edges),
                offset=width,
                offset_type="OFFSET",
                segments=segments,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )
    bmesh.ops.translate(temp, vec=Vector(center), verts=temp.verts)
    _merge(bm, temp)


def add_cylinder(
    bm: bmesh.types.BMesh,
    radius: float,
    height: float,
    center: Vec3 = (0.0, 0.0, 0.0),
    segments: int = 32,
    radius_top: float | None = None,
    axis: str = "Z",
    caps: bool = True,
) -> None:
    temp = bmesh.new()
    bmesh.ops.create_cone(
        temp,
        cap_ends=caps,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=radius if radius_top is None else radius_top,
        depth=height,
    )
    if axis == "X":
        bmesh.ops.rotate(temp, verts=temp.verts, cent=Vector(), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"))
    elif axis == "Y":
        bmesh.ops.rotate(temp, verts=temp.verts, cent=Vector(), matrix=Matrix.Rotation(math.pi / 2, 3, "X"))
    for face in temp.faces:
        face.smooth = len(face.verts) == 4
    bmesh.ops.translate(temp, vec=Vector(center), verts=temp.verts)
    _merge(bm, temp)


def add_sphere(
    bm: bmesh.types.BMesh,
    radius: float,
    center: Vec3 = (0.0, 0.0, 0.0),
    subdivisions: int = 2,
    scale: Vec3 = (1.0, 1.0, 1.0),
    jitter: float = 0.0,
    seed: int = 0,
) -> None:
    temp = bmesh.new()
    bmesh.ops.create_icosphere(temp, subdivisions=subdivisions, radius=radius)
    if jitter > 0:
        for index, vert in enumerate(temp.verts):
            n = math.sin(index * 12.9898 + seed * 78.233) * 43758.5453
            offset = (n - math.floor(n) - 0.5) * 2 * jitter
            vert.co += vert.co.normalized() * offset * radius
    bmesh.ops.scale(temp, vec=Vector(scale), verts=temp.verts)
    for face in temp.faces:
        face.smooth = True
    bmesh.ops.translate(temp, vec=Vector(center), verts=temp.verts)
    _merge(bm, temp)


def uv_layer_of(bm: bmesh.types.BMesh) -> bmesh.types.BMLayerItem:
    """The single UV layer, always named "UVMap" so merged parts share it (TEXCOORD_0)."""
    return bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")


def merge_into(target: bmesh.types.BMesh, source: bmesh.types.BMesh) -> None:
    _merge(target, source)


def _merge(target: bmesh.types.BMesh, source: bmesh.types.BMesh) -> None:
    mesh = bpy.data.meshes.new("__merge")
    source.to_mesh(mesh)
    source.free()
    target.from_mesh(mesh)
    bpy.data.meshes.remove(mesh)


def box_project_uvs(
    bm: bmesh.types.BMesh, offset: Vec3 = (0.0, 0.0, 0.0), skip_materials: set[int] | None = None
) -> None:
    """World-metre box projection: each face uses the plane of its dominant normal axis."""
    bm.normal_update()
    uv_layer = uv_layer_of(bm)
    ox, oy, oz = offset
    for face in bm.faces:
        if skip_materials and face.material_index in skip_materials:
            continue
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            x, y, z = loop.vert.co.x + ox, loop.vert.co.y + oy, loop.vert.co.z + oz
            if az >= ax and az >= ay:
                uv = (x, y if n.z >= 0 else -y)
            elif ax >= ay:
                uv = (y if n.x >= 0 else -y, z)
            else:
                uv = (-x if n.y >= 0 else x, z)
            loop[uv_layer].uv = uv


def mesh_object(
    name: str,
    bm: bmesh.types.BMesh,
    collection: bpy.types.Collection,
    location: Vec3 = (0.0, 0.0, 0.0),
    rotation_z_deg: float = 0.0,
    material_slots: list[bpy.types.Material] | None = None,
    smooth_angle_deg: float = 35.0,
    mesh_name: str | None = None,
    project_uvs: bool = True,
) -> bpy.types.Object:
    """Creates a mesh object from a bmesh (UVs projected in world metres at its location)."""
    if project_uvs:
        box_project_uvs(bm, location)
    mesh = bpy.data.meshes.new(mesh_name or name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for material in material_slots or []:
        mesh.materials.append(material)
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(smooth_angle_deg))
    weighted_normals(mesh, smooth_angle_deg)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = (0.0, 0.0, math.radians(rotation_z_deg))
    collection.objects.link(obj)
    return obj


class PartBuilder:
    """Accumulates parts per material for one furniture item → one mesh with material slots."""

    def __init__(self) -> None:
        self.parts: dict[str, bmesh.types.BMesh] = {}
        self.order: list[str] = []
        #: Materials whose parts carry authored UVs (leaf cards) instead of the box projection.
        self.keep_uv: set[str] = set()

    def bm(self, material: str, keep_uv: bool = False) -> bmesh.types.BMesh:
        if material not in self.parts:
            self.parts[material] = bmesh.new()
            self.order.append(material)
        if keep_uv:
            self.keep_uv.add(material)
        return self.parts[material]

    def to_mesh(self, name: str, materials: dict[str, bpy.types.Material]) -> bpy.types.Mesh:
        """Builds a mesh datablock in the item's local frame (UVs: local box projection in metres)."""
        combined = bmesh.new()
        for index, key in enumerate(self.order):
            part = self.parts[key]
            for face in part.faces:
                face.material_index = index
            _merge(combined, part)
        self.parts.clear()
        skip = {index for index, key in enumerate(self.order) if key in self.keep_uv}
        box_project_uvs(combined, skip_materials=skip)
        mesh = bpy.data.meshes.new(name)
        combined.normal_update()
        combined.to_mesh(mesh)
        combined.free()
        for key in self.order:
            mesh.materials.append(materials[key])
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=math.radians(35.0))
        weighted_normals(mesh, 35.0)
        return mesh

    def build(
        self,
        name: str,
        collection: bpy.types.Collection,
        location: Vec3,
        rotation_z_deg: float,
        materials: dict[str, bpy.types.Material],
    ) -> bpy.types.Object:
        combined = bmesh.new()
        slots: list[bpy.types.Material] = []
        for index, key in enumerate(self.order):
            part = self.parts[key]
            for face in part.faces:
                face.material_index = index
            _merge(combined, part)
            slots.append(materials[key])
        # UVs: project in the item's rotated world frame so grain stays continuous.
        rot = Matrix.Rotation(math.radians(rotation_z_deg), 4, "Z")
        world = bmesh.new()
        temp_mesh = bpy.data.meshes.new("__uv")
        combined.to_mesh(temp_mesh)
        world.from_mesh(temp_mesh)
        bpy.data.meshes.remove(temp_mesh)
        bmesh.ops.transform(world, matrix=rot, verts=world.verts)
        world.normal_update()
        box_project_uvs(world, location)
        uv_src = world.loops.layers.uv.verify()
        uv_dst = combined.loops.layers.uv.verify()
        for f_src, f_dst in zip(world.faces, combined.faces, strict=True):
            for l_src, l_dst in zip(f_src.loops, f_dst.loops, strict=True):
                l_dst[uv_dst].uv = l_src[uv_src].uv
        world.free()
        mesh = bpy.data.meshes.new(name)
        combined.normal_update()
        combined.to_mesh(mesh)
        combined.free()
        for material in slots:
            mesh.materials.append(material)
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=math.radians(35.0))
        obj = bpy.data.objects.new(name, mesh)
        obj.location = location
        obj.rotation_euler = (0.0, 0.0, math.radians(rotation_z_deg))
        collection.objects.link(obj)
        return obj


def ensure_collection(name: str, parent: bpy.types.Collection) -> bpy.types.Collection:
    collection = bpy.data.collections.get(name)
    if collection is None:
        collection = bpy.data.collections.new(name)
    if collection.name not in parent.children:
        parent.children.link(collection)
    return collection


def empty(
    name: str,
    collection: bpy.types.Collection,
    location: Vec3,
    display: str = "PLAIN_AXES",
    size: float = 0.2,
) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = display
    obj.empty_display_size = size
    obj.location = location
    collection.objects.link(obj)
    return obj


# --- Detail primitives ---------------------------------------------------------------------------


def weighted_normals(mesh: bpy.types.Mesh, angle_deg: float = 35.0) -> None:
    """Face-area weighted custom normals (keeps bevels crisp and flat faces flat).

    Each corner's normal is the area-weighted sum of the normals of the faces around its vertex
    whose normal lies within ``angle_deg`` of the corner's own face, which is what the
    Weighted Normal modifier does in face-area mode with "keep sharp".
    """
    import numpy as np

    n_polys, n_loops = len(mesh.polygons), len(mesh.loops)
    if n_polys == 0:
        return
    normals = np.empty(n_polys * 3, dtype=np.float64)
    mesh.polygons.foreach_get("normal", normals)
    normals = normals.reshape(-1, 3)
    areas = np.empty(n_polys, dtype=np.float64)
    mesh.polygons.foreach_get("area", areas)
    starts = np.empty(n_polys, dtype=np.int64)
    totals = np.empty(n_polys, dtype=np.int64)
    mesh.polygons.foreach_get("loop_start", starts)
    mesh.polygons.foreach_get("loop_total", totals)
    loop_vert = np.empty(n_loops, dtype=np.int64)
    mesh.loops.foreach_get("vertex_index", loop_vert)
    loop_poly = np.repeat(np.arange(n_polys), totals)
    order = np.argsort(loop_vert, kind="stable")
    sorted_verts = loop_vert[order]
    bounds = np.searchsorted(sorted_verts, np.arange(len(mesh.vertices) + 1))
    cos_limit = math.cos(math.radians(angle_deg))
    weighted = normals * areas[:, None]
    result = np.zeros((n_loops, 3), dtype=np.float64)
    for v in range(len(mesh.vertices)):
        corners = order[bounds[v] : bounds[v + 1]]
        if len(corners) == 0:
            continue
        polys = loop_poly[corners]
        own = normals[polys]
        similar = (own @ normals[polys].T) >= cos_limit
        result[corners] = similar.astype(np.float64) @ weighted[polys]
    lengths = np.linalg.norm(result, axis=1)
    fallback = lengths < 1e-12
    result[fallback] = normals[loop_poly[fallback]]
    lengths[fallback] = 1.0
    result /= lengths[:, None]
    mesh.normals_split_custom_set(result.tolist())


def add_tube(
    bm: bmesh.types.BMesh,
    points: list[Vec3],
    radii: list[float],
    sides: int = 8,
    cap_end: bool = True,
    flare: float = 0.0,
) -> None:
    """Skins a polyline into a tapered tube (parallel-transport frames, no twisting).

    The start stays open (branches start inside their parent); the end closes in a point.
    ``flare`` widens the first ring (a trunk's root flare).
    """
    if len(points) < 2:
        return
    temp = bmesh.new()
    pts = [Vector(p) for p in points]
    tangent = (pts[1] - pts[0]).normalized()
    helper = Vector((0.0, 0.0, 1.0)) if abs(tangent.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    normal = tangent.cross(helper).normalized()
    rings = []
    for index, point in enumerate(pts):
        if index == 0:
            t = (pts[1] - pts[0]).normalized()
        elif index == len(pts) - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[index + 1] - pts[index - 1]).normalized()
        normal = (normal - t * normal.dot(t)).normalized()
        binormal = t.cross(normal)
        radius = radii[index] * (1.0 + flare if index == 0 else 1.0)
        ring = []
        for k in range(sides):
            a = 2 * math.pi * k / sides
            ring.append(temp.verts.new(point + (normal * math.cos(a) + binormal * math.sin(a)) * radius))
        rings.append(ring)
    for a, b in zip(rings, rings[1:], strict=False):
        for k in range(sides):
            face = temp.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
            face.smooth = True
    if cap_end:
        tip_dir = (pts[-1] - pts[-2]).normalized()
        tip = temp.verts.new(pts[-1] + tip_dir * radii[-1] * 1.5)
        last = rings[-1]
        for k in range(sides):
            face = temp.faces.new((last[k], last[(k + 1) % sides], tip))
            face.smooth = True
    _merge(bm, temp)


def add_card(
    bm: bmesh.types.BMesh,
    base: Vec3,
    direction: Vec3,
    normal: Vec3,
    length: float,
    width: float,
    uv_rect: tuple[float, float, float, float],
) -> None:
    """A leaf card: a quad whose base edge sits on ``base`` (on a twig) and runs along ``direction``.

    ``uv_rect`` = (u0, v0, u1, v1) of one leaf in the atlas; the stem is at v0.
    """
    temp = bmesh.new()
    d = Vector(direction).normalized()
    n = Vector(normal).normalized()
    side = d.cross(n).normalized() * (width / 2)
    b = Vector(base) - d * (length * 0.04)
    tip = b + d * length
    verts = [temp.verts.new(co) for co in (b - side, b + side, tip + side, tip - side)]
    face = temp.faces.new(verts)
    face.smooth = True
    uv_layer = uv_layer_of(temp)
    u0, v0, u1, v1 = uv_rect
    for loop, uv in zip(face.loops, ((u0, v0), (u1, v0), (u1, v1), (u0, v1)), strict=True):
        loop[uv_layer].uv = uv
    _merge(bm, temp)


def add_cushion(
    bm: bmesh.types.BMesh,
    size: Vec3,
    center: Vec3,
    sag: float = 0.12,
    puff: float = 0.1,
    piping: float = 0.0055,
    tilt_deg: float = 0.0,
    cuts: int = 7,
) -> None:
    """Upholstered cushion: a subdivided box with puffed faces, a seated dip and piped seams.

    ``size`` is (width X, depth Y, thickness Z) before ``tilt_deg`` (rotation about X, for backs).
    """
    w, d, h = size
    temp = bmesh.new()
    bmesh.ops.create_cube(temp, size=1.0)
    bmesh.ops.subdivide_edges(temp, edges=list(temp.edges), cuts=cuts, use_grid_fill=True)
    for vert in temp.verts:
        nx, ny, nz = (max(-1.0, min(1.0, 2 * c)) for c in vert.co)
        f = (1 - nx * nx) * (1 - ny * ny)
        x = nx * w / 2 * (1 - 0.045 * nz * nz) + nx * puff * 0.25 * h * (1 - ny * ny) * (1 - nz * nz)
        y = ny * d / 2 * (1 - 0.045 * nz * nz) + ny * puff * 0.25 * h * (1 - nx * nx) * (1 - nz * nz)
        z = nz * h / 2 * (1 + puff * f)
        if nz > 0:
            z -= sag * h * math.exp(-((nx / 0.55) ** 2 + (ny / 0.65) ** 2)) * nz
        vert.co = Vector((x, y, z))
    for face in temp.faces:
        face.smooth = True
    if piping > 0:
        for sz in (-1, 1):
            rim = [
                (sx * w / 2 * 0.955, sy * d / 2 * 0.955, sz * h / 2)
                for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))
            ]
            for a, b in zip(rim, rim[1:], strict=False):
                _piping(temp, Vector(a), Vector(b), piping)
    if tilt_deg:
        bmesh.ops.rotate(
            temp, verts=temp.verts, cent=Vector(), matrix=Matrix.Rotation(math.radians(tilt_deg), 3, "X")
        )
    bmesh.ops.translate(temp, vec=Vector(center), verts=temp.verts)
    _merge(bm, temp)


def _piping(bm: bmesh.types.BMesh, a: Vector, b: Vector, radius: float) -> None:
    axis = b - a
    length = axis.length
    if length < 1e-6:
        return
    temp = bmesh.new()
    bmesh.ops.create_cone(
        temp, cap_ends=True, segments=8, radius1=radius, radius2=radius, depth=length + radius
    )
    quat = axis.normalized().to_track_quat("Z", "Y")
    bmesh.ops.rotate(temp, verts=temp.verts, cent=Vector(), matrix=quat.to_matrix())
    bmesh.ops.translate(temp, vec=(a + b) / 2, verts=temp.verts)
    for face in temp.faces:
        face.smooth = True
    _merge(bm, temp)


def add_sweep_rect(
    bm: bmesh.types.BMesh, points: list[Vec3], outward: list[Vec3], width: float, depth: float, axis: Vec3
) -> None:
    """Sweeps a rectangle along a planar curve: ``width`` along ``axis`` (normal to the curve plane),
    ``depth`` along each point's ``outward`` direction (the profile hangs inward from the curve).
    """
    temp = bmesh.new()
    ax = Vector(axis).normalized() * (width / 2)
    rings = []
    for p, o in zip(points, outward, strict=True):
        pv, ov = Vector(p), Vector(o).normalized()
        inner = pv - ov * depth
        rings.append([temp.verts.new(c) for c in (pv - ax, pv + ax, inner + ax, inner - ax)])
    for a, b in zip(rings, rings[1:], strict=False):
        for k in range(4):
            temp.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
    temp.faces.new(list(reversed(rings[0])))
    temp.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(temp, faces=temp.faces)
    _merge(bm, temp)


def _rect_minus(
    rect: tuple[float, float, float, float], hole: tuple[float, float, float, float]
) -> list[tuple[float, float, float, float]]:
    """Axis-aligned rectangle difference (x0, x1, y0, y1) → up to four pieces."""
    x0, x1, y0, y1 = rect
    hx0, hx1, hy0, hy1 = hole
    if hx0 >= x1 or hx1 <= x0 or hy0 >= y1 or hy1 <= y0:
        return [rect]
    pieces = []
    if hx0 > x0:
        pieces.append((x0, hx0, y0, y1))
    if hx1 < x1:
        pieces.append((hx1, x1, y0, y1))
    cx0, cx1 = max(x0, hx0), min(x1, hx1)
    if hy0 > y0:
        pieces.append((cx0, cx1, y0, hy0))
    if hy1 < y1:
        pieces.append((cx0, cx1, hy1, y1))
    return pieces


def add_tiles(
    bm: bmesh.types.BMesh,
    area: tuple[float, float, float, float],
    z_top: float,
    module: tuple[float, float],
    thickness: float = 0.02,
    joint: float = 0.003,
    bond: str = "running",
    holes: list[tuple[float, float, float, float]] | None = None,
    seed: int = 1,
) -> None:
    """Lays tiles or planks (module = length along X, width along Y) over ``area`` (Blender x0, x1, y0, y1).

    Each piece is a softly bevelled box with its own UV offset, so the stone or grain varies
    from piece to piece. ``bond``: "running" (half offset), "third" (planks) or "stack".
    """
    x0, x1, y0, y1 = area
    length, width = module
    rows = max(1, math.ceil((y1 - y0) / width))
    shift = {"running": 0.5, "third": 1 / 3, "stack": 0.0}.get(bond, 0.5)
    count = 0
    for r in range(rows):
        ry0 = y0 + r * width
        ry1 = min(y1, ry0 + width)
        offset = ((r * shift) % 1.0) * length
        x = x0 - offset
        while x < x1 - 1e-6:
            rect = (max(x0, x), min(x1, x + length), ry0, ry1)
            x += length
            pieces = [rect]
            for hole in holes or []:
                pieces = [p for piece in pieces for p in _rect_minus(piece, hole)]
            for px0, px1, py0, py1 in pieces:
                w, d = px1 - px0 - joint, py1 - py0 - joint
                if w < 0.01 or d < 0.01:
                    continue
                count += 1
                n = math.sin(count * 12.9898 + seed * 78.233) * 43758.5453
                m = math.sin(count * 39.3468 + seed * 11.135) * 24634.6345
                temp = bmesh.new()
                add_box(
                    temp,
                    (w, d, thickness),
                    ((px0 + px1) / 2, (py0 + py1) / 2, z_top - thickness / 2),
                    bevel=min(0.0025, joint),
                    segments=1,
                )
                box_project_uvs(
                    temp, (round((n - math.floor(n)) * 7.0, 3), round((m - math.floor(m)) * 7.0, 3), 0.0)
                )
                _merge(bm, temp)
