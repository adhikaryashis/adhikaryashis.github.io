"""Sourced CC0 models (Poly Haven glTF in assets/source/models/<key>/) → LIB meshes (bpy).

Each model is imported once per job into a throwaway scene, its parts are joined into one mesh
(material slots kept, one "UVMap"), decimated to the studio triangle budget, given weighted
normals and placed with its base centre at the origin (front facing -Y, as the templates).
Per-item meshes are that base mesh uniformly scaled to the layout size and shared by every item
of the same size (glTF mesh instances). Materials are renamed MAT_model__<key>-<n>.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import bmesh
import bpy
from mathutils import Matrix, Vector

from .layout import ModelChoice, model_scale
from .mesh import weighted_normals

MODEL_ROOT = Path("assets") / "source" / "models"
#: key → (base mesh, (width, depth, height)) for the current job.
_BASE: dict[str, tuple[bpy.types.Mesh, tuple[float, float, float]]] = {}


def reset() -> None:
    _BASE.clear()


def _gltf_file(repo_root: Path, key: str) -> Path | None:
    folder = repo_root / MODEL_ROOT / key
    if not folder.is_dir():
        return None
    files = sorted(folder.glob("*.gltf"))
    return files[0] if files else None


def _adopt_material(material: bpy.types.Material, name: str) -> None:
    existing = bpy.data.materials.get(name)
    if existing is not None and existing != material:
        existing.user_remap(material)
        bpy.data.materials.remove(existing)
    material.name = name
    material.use_fake_user = True
    material["studio_lib"] = True
    material["studio_model"] = True


def _import(
    path: Path, key: str, max_triangles: int, log: Any
) -> tuple[bpy.types.Mesh, tuple[float, float, float]]:
    scratch = bpy.data.scenes.new(f"__import_{key}")
    try:
        with bpy.context.temp_override(scene=scratch, view_layer=scratch.view_layers[0]):
            bpy.ops.import_scene.gltf(filepath=str(path), import_shading="NORMALS", merge_vertices=True)
        meshes = [o for o in scratch.objects if o.type == "MESH"]
        if not meshes:
            raise RuntimeError(f"model {key}: no meshes in {path.name}")
        slots: list[bpy.types.Material] = []
        combined = bmesh.new()
        for obj in meshes:
            data = obj.data.copy()
            data.transform(obj.matrix_world)
            while len(data.uv_layers) > 1:
                data.uv_layers.remove(data.uv_layers[-1])
            if data.uv_layers:
                data.uv_layers[0].name = "UVMap"
            index_map = []
            for material in data.materials:
                if material is not None and material not in slots:
                    slots.append(material)
                index_map.append(slots.index(material) if material is not None else 0)
            before = len(combined.faces)
            combined.from_mesh(data)
            combined.faces.ensure_lookup_table()
            for face in combined.faces[before:]:
                face.material_index = index_map[face.material_index] if index_map else 0
            bpy.data.meshes.remove(data)
        lo = Vector([min(v.co[i] for v in combined.verts) for i in range(3)])
        hi = Vector([max(v.co[i] for v in combined.verts) for i in range(3)])
        bmesh.ops.translate(
            combined, vec=Vector((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)), verts=combined.verts
        )
        triangles = sum(len(f.verts) - 2 for f in combined.faces)
        mesh = bpy.data.meshes.new(f"SRC_{key}")
        combined.to_mesh(mesh)
        combined.free()
        for material in slots:
            mesh.materials.append(material)
        if triangles > max_triangles:
            holder = bpy.data.objects.new(f"__decimate_{key}", mesh)
            scratch.collection.objects.link(holder)
            modifier = holder.modifiers.new("decimate", "DECIMATE")
            modifier.ratio = max_triangles / triangles
            depsgraph = scratch.view_layers[0].depsgraph
            depsgraph.update()
            reduced = bpy.data.meshes.new_from_object(holder.evaluated_get(depsgraph), depsgraph=depsgraph)
            bpy.data.objects.remove(holder)
            bpy.data.meshes.remove(mesh)
            mesh = reduced
            mesh.name = f"SRC_{key}"
            log(f"model {key}: decimated {triangles} → ~{max_triangles} triangles")
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=0.6)
        weighted_normals(mesh, 34.0)
        for index, material in enumerate(list(mesh.materials)):
            if material is not None:
                _adopt_material(material, f"MAT_model__{key}-{index + 1}")
        return mesh, (hi.x - lo.x, hi.y - lo.y, hi.z - lo.z)
    finally:
        leftovers = list(scratch.objects)
        owned = [o.data for o in leftovers if isinstance(o.data, bpy.types.Mesh)]
        bpy.data.batch_remove(leftovers)
        bpy.data.batch_remove([m for m in owned if m.users == 0])
        bpy.data.scenes.remove(scratch)


def item_mesh(
    repo_root: Path,
    choice: ModelChoice,
    item_size: tuple[float, float, float],
    fresh: set[str],
    log: Any,
) -> bpy.types.Mesh | None:
    """The (shared) scaled mesh for an item, or None when the model has not been sourced."""
    if choice.key not in _BASE:
        path = _gltf_file(repo_root, choice.key)
        if path is None:
            log(f"model {choice.key}: not sourced (npm run asset:source); using the procedural template")
            return None
        _BASE[choice.key] = _import(path, choice.key, choice.max_triangles, log)
    base, size = _BASE[choice.key]
    scale = round(model_scale(choice.fit, size, item_size), 3)
    name = f"LIB_model-{choice.key}-{int(round(scale * 1000))}"
    mesh = bpy.data.meshes.get(name)
    if mesh is not None and name in fresh:
        return mesh
    scaled = base.copy()
    scaled.transform(Matrix.Scale(scale, 4))
    if mesh is not None:
        mesh.user_remap(scaled)
        bpy.data.meshes.remove(mesh)
    scaled.name = name
    fresh.add(name)
    return scaled
