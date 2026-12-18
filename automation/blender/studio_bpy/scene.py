"""Environment scene builder and inspector (bpy).

``build_environment`` (re)creates SCN_<id> inside the single studio project from
assets/environments/<id>/{environment,layout}.json. Object names inside studio.blend
carry a ``~<env-id>`` scope suffix (Blender names are file-global); exports strip it.
"""

from __future__ import annotations

import json
import math
import os
from pathlib import Path
from typing import Any

import bpy
from mathutils import Matrix, Vector

from . import furniture, lighting, materials, sourced
from .geometry import blender_to_gltf, gltf_to_blender
from .layout import instance_key, item_size, item_transform, model_choice
from .lighting import RENDER_ONLY
from .mesh import PartBuilder
from .naming import (
    camera_name,
    door_name,
    hotspot_name,
    layer_name,
    light_name,
    scene_name,
    scope_of,
    scoped,
    unscoped,
)
from .spec import BuildSpec

LIB_FURNITURE = "LIB_furniture"
#: LIB_ meshes (re)built during the current job; older ones are regenerated on first use.
FRESH_LIB_MESHES: set[str] = set()
TEXTURES = Path("assets") / "source" / "textures"


def _remove_environment(env_id: str) -> None:
    name = scene_name(env_id)
    scene = bpy.data.scenes.get(name)
    objects = [o for o in bpy.data.objects if scope_of(o.name) == env_id]
    bpy.data.batch_remove(objects)
    collections = [c for c in bpy.data.collections if scope_of(c.name) == env_id]
    bpy.data.batch_remove(collections)
    if scene is not None:
        bpy.data.scenes.remove(scene)
    for datablocks in (bpy.data.meshes, bpy.data.lights, bpy.data.cameras):
        stale = [
            d
            for d in datablocks
            if d.users == 0 and (scope_of(d.name) == env_id or d.name.startswith("LIB_"))
        ]
        bpy.data.batch_remove(stale)


def _lib_collection() -> bpy.types.Collection:
    collection = bpy.data.collections.get(LIB_FURNITURE) or bpy.data.collections.new(LIB_FURNITURE)
    collection.use_fake_user = True
    return collection


def _configure_scene(scene: bpy.types.Scene) -> None:
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.unit_settings.length_unit = "METERS"
    scene.render.engine = "CYCLES"
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "None"
    scene.cycles.device = "CPU"


def build_environment(spec: BuildSpec, repo_root: Path, log: Any) -> dict[str, Any]:
    env, layout, env_id = spec.env, spec.layout, spec.env_id
    _remove_environment(env_id)
    scene = bpy.data.scenes.new(scene_name(env_id))
    _configure_scene(scene)
    scene["studio_env_id"] = env_id
    scene["studio_version"] = env["version"]
    scene["studio_glazing_bearing"] = float(layout.get("glazingBearingDeg", 0.0))

    def sc(name: str) -> str:
        return scoped(name, env_id)

    textures_root = repo_root / TEXTURES
    cache: dict[str, bpy.types.Material] = {}

    def mat(slot: str) -> bpy.types.Material:
        return materials.resolve(spec.material_for(slot), spec.library, textures_root, cache)

    # Layers: a collection (organisation) + an empty (exported glTF parent node) per declared layer.
    layers: dict[str, tuple[bpy.types.Collection, bpy.types.Object]] = {}
    for layer in sorted(env.get("layers", []), key=lambda entry: entry["order"]):
        collection = bpy.data.collections.new(sc(layer_name(layer["id"])))
        scene.collection.children.link(collection)
        parent = bpy.data.objects.new(sc(layer_name(layer["id"])), None)
        parent.empty_display_size = 0.3
        collection.objects.link(parent)
        layers[layer["id"]] = (collection, parent)
    views = bpy.data.collections.new(sc("VIEWS"))
    scene.collection.children.link(views)

    doors: list[Any] = []
    windows: list[Any] = []
    if layout.get("shell"):
        doors, windows = shell_build(env_id, env["dimensions"], layout["shell"], layers, mat, sc)
    uplights: list[dict[str, Any]] = []
    if layout.get("portals"):
        from .shell import build_colonnade

        uplights = build_colonnade(layout["portals"], layers, mat, sc)

    light_layer = "lighting" if "lighting" in layers else next(iter(layers))
    lib = _lib_collection()
    ceiling = float(env["dimensions"]["height"])
    shared: dict[str, int] = {}
    for item in layout.get("items", []):
        size = item_size(item)
        transform = item_transform(item)
        if "slots" in item:
            mats = {part: spec.material_for(slot) for part, slot in item["slots"].items()}
        else:
            mats = {"body": spec.material_for(item["slot"])}
        params = dict(item.get("params", {}))
        if "light" in item:
            params["_light"] = item["light"]
        builder = furniture.BUILDERS[item["kind"]]
        base_y = float(item["position"][1])
        choice = model_choice(item)
        model_mesh = (
            sourced.item_mesh(repo_root, choice, size, FRESH_LIB_MESHES, log) if choice is not None else None
        )
        template = (
            builder(size, mats, params, ceiling - base_y)
            if model_mesh is None
            else furniture.Template(PartBuilder())
        )
        if model_mesh is not None:
            mesh = model_mesh
            mesh_name = mesh.name
            if bpy.data.objects.get(mesh_name) is None:
                lib.objects.link(bpy.data.objects.new(mesh_name, mesh))
        else:
            key = instance_key(item, mats)
            mesh_name = f"LIB_{key}"
            mesh = bpy.data.meshes.get(mesh_name)
            if mesh is None or mesh_name not in FRESH_LIB_MESHES:
                names = list(template.parts.order)
                resolved = {v: materials.resolve(v, spec.library, textures_root, cache) for v in names}
                fresh = template.parts.to_mesh(f"{mesh_name}.new", resolved)
                if mesh is not None:
                    mesh.user_remap(fresh)
                    bpy.data.meshes.remove(mesh)
                fresh.name = mesh_name
                mesh = fresh
                FRESH_LIB_MESHES.add(mesh_name)
                if bpy.data.objects.get(mesh_name) is None:
                    lib.objects.link(bpy.data.objects.new(mesh_name, mesh))
            else:
                for part in template.parts.parts.values():
                    part.free()
        shared[mesh_name] = shared.get(mesh_name, 0) + 1
        collection, parent = layers[item["layer"]]
        obj = bpy.data.objects.new(sc(item["id"]), mesh)
        obj.location = transform.location
        obj.rotation_euler = (0.0, 0.0, math.radians(transform.rotation_z_deg))
        collection.objects.link(obj)
        obj.parent = parent
        if template.lights:
            # Light fittings never cast shadows: the lamp inside a shade or globe must reach the room.
            obj.visible_shadow = False
        item_matrix = Matrix.Translation(Vector(transform.location)) @ Matrix.Rotation(
            math.radians(transform.rotation_z_deg), 4, "Z"
        )
        group = furniture.LIGHT_GROUPS.get(item["kind"])
        for index, light_spec in enumerate(template.lights):
            suffix = item["id"] if len(template.lights) == 1 else f"{item['id']}-{index + 1}"
            l_collection, l_parent = layers[light_layer]
            lighting.practical_light(
                sc(light_name(group or "fixture", suffix)), light_spec, l_collection, l_parent, item_matrix
            )

    for up in uplights:
        l_collection, l_parent = layers.get("lighting", layers.get("structure", next(iter(layers.values()))))
        lighting.uplight(
            sc(light_name("uplight", up["id"])),
            up["location"],
            up["power"],
            up["kelvin"],
            l_collection,
            l_parent,
        )

    # Cameras (full-frame equivalent focal length; vertical sensor fit so FOV is aspect-independent).
    for viewpoint in env["viewpoints"]:
        name = sc(camera_name(viewpoint["id"]))
        data = bpy.data.cameras.new(name)
        data.lens = float(viewpoint.get("focalLengthMm", 28))
        data.sensor_fit = "VERTICAL"
        data.sensor_height = 24.0
        data.sensor_width = 36.0
        data.clip_start = 0.05
        data.clip_end = 200.0
        cam = bpy.data.objects.new(name, data)
        position = Vector(gltf_to_blender(tuple(viewpoint["position"])))
        target = Vector(gltf_to_blender(tuple(viewpoint["target"])))
        cam.location = position
        cam.rotation_euler = (target - position).to_track_quat("-Z", "Y").to_euler()
        views.objects.link(cam)
        if viewpoint["id"] == env["defaultViewpoint"]:
            scene.camera = cam

    for hotspot in env.get("hotspots", []):
        marker = bpy.data.objects.new(sc(hotspot_name(hotspot["id"])), None)
        marker.empty_display_type = "SPHERE"
        marker.empty_display_size = 0.08
        marker.location = gltf_to_blender(tuple(hotspot["position"]))
        views.objects.link(marker)

    for door in doors:
        marker = bpy.data.objects.new(sc(door_name(door.target)), None)
        marker.empty_display_type = "CUBE"
        marker.empty_display_size = 0.15
        marker.location = door.location
        views.objects.link(marker)

    scene["studio_windows"] = json.dumps(
        [
            {
                "wall": w.wall,
                "center": list(w.center),
                "width": w.width,
                "height": w.height,
                "normal": list(w.normal),
            }
            for w in windows
        ]
    )
    preset_id = env["lighting"]["default"]
    from .presets import get_preset

    lighting.apply_preset(
        scene,
        env_id,
        get_preset(preset_id),
        repo_root,
        float(scene["studio_glazing_bearing"]),
        json.loads(scene["studio_windows"]),
    )
    for view_layer in scene.view_layers:
        view_layer.update()
    log(f"{env_id}: built {len(scene.objects)} objects, {len(shared)} shared meshes, preset {preset_id}")
    return {
        "scene": scene.name,
        "objects": len(scene.objects),
        "sharedMeshes": len(shared),
        "instancedObjects": sum(n for n in shared.values() if n > 1),
    }


def shell_build(
    env_id: str, dims: dict[str, float], shell: dict[str, Any], layers: Any, mat: Any, sc: Any
) -> Any:
    from .shell import build_room_shell

    return build_room_shell(env_id, dims, shell, layers, mat, sc)


def remove_default_scene() -> None:
    """Drops Blender's startup scene (Cube/Light/Camera) from a brand-new project."""
    scene = bpy.data.scenes.get("Scene")
    if scene is None or len(bpy.data.scenes) < 2:
        return
    objects = [o for o in scene.objects if o.name in ("Cube", "Light", "Camera")]
    bpy.data.batch_remove(objects)
    bpy.data.scenes.remove(scene)


def relativise_images(blend_path: Path) -> None:
    """Stores every external image path relative to the .blend (//...), never absolute."""
    base = blend_path.parent
    for image in bpy.data.images:
        if image.source != "FILE" or image.packed_file is not None or not image.filepath:
            continue
        absolute = Path(bpy.path.abspath(image.filepath))
        try:
            relative = os.path.relpath(absolute, base).replace("\\", "/")
        except ValueError:  # different drive
            continue
        image.filepath = f"//{relative}"


# --- Inspection ---------------------------------------------------------------------------------------


def _triangles(mesh: bpy.types.Mesh) -> int:
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


def snapshot(scene: bpy.types.Scene, repo_root: Path) -> dict[str, Any]:
    """Inspection data for one environment scene (export view: scope suffixes stripped)."""
    env_id = scene.get("studio_env_id") or scene.name.removeprefix("SCN_")
    for view_layer in scene.view_layers:
        view_layer.update()  # matrix_world is only valid after a depsgraph evaluation
    objects: list[dict[str, Any]] = []
    cameras: list[str] = []
    lights: list[str] = []
    hotspots: list[str] = []
    doors: list[str] = []
    layers: list[str] = []
    used_materials: set[str] = set()
    triangles = 0
    tri_cache: dict[str, int] = {}
    layer_bounds: dict[str, dict[str, list[float]]] = {}
    lo = [math.inf] * 3
    hi = [-math.inf] * 3
    for obj in scene.objects:
        if obj.get(RENDER_ONLY):
            continue
        name = unscoped(obj.name)
        entry: dict[str, Any] = {"name": name, "type": obj.type, "scale": list(obj.scale)}
        if obj.parent is not None:
            entry["parent"] = unscoped(obj.parent.name)
        if obj.type == "EMPTY":
            if name.startswith("LYR_"):
                layers.append(name)
            elif name.startswith("HOT_"):
                hotspots.append(name)
            elif name.startswith("DOOR_"):
                doors.append(name)
        elif obj.type == "CAMERA":
            cameras.append(name)
        elif obj.type == "LIGHT":
            lights.append(name)
        elif obj.type == "MESH":
            mesh = obj.data
            if mesh.name not in tri_cache:
                tri_cache[mesh.name] = _triangles(mesh)
            entry["triangles"] = tri_cache[mesh.name]
            entry["mesh"] = unscoped(mesh.name)
            entry["materials"] = [m.name for m in mesh.materials if m is not None]
            used_materials.update(entry["materials"])
            triangles += entry["triangles"]
            corners = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
            gltf = [blender_to_gltf(tuple(c)) for c in corners]
            layer = entry.get("parent")
            for p in gltf:
                for i in range(3):
                    lo[i] = min(lo[i], p[i])
                    hi[i] = max(hi[i], p[i])
                if layer:
                    bounds = layer_bounds.setdefault(layer, {"min": [math.inf] * 3, "max": [-math.inf] * 3})
                    for i in range(3):
                        bounds["min"][i] = min(bounds["min"][i], p[i])
                        bounds["max"][i] = max(bounds["max"][i], p[i])
        objects.append(entry)

    images: list[dict[str, Any]] = []
    seen: set[str] = set()
    for material_name in sorted(used_materials):
        material = bpy.data.materials[material_name]
        if not material.node_tree:
            continue
        for node in material.node_tree.nodes:
            if node.type == "TEX_IMAGE" and node.image is not None and node.image.name not in seen:
                seen.add(node.image.name)
                image = node.image
                absolute = Path(bpy.path.abspath(image.filepath))
                images.append(
                    {
                        "name": image.name,
                        "path": image.filepath.replace("\\", "/"),
                        "repoPath": _repo_relative(absolute, repo_root),
                        "exists": absolute.exists(),
                        "packed": image.packed_file is not None,
                        "size": list(image.size) if absolute.exists() else [0, 0],
                    }
                )
    return {
        "scene": scene.name,
        "envId": env_id,
        "version": scene.get("studio_version"),
        "unitScale": scene.unit_settings.scale_length,
        "lengthUnit": scene.unit_settings.length_unit,
        "objects": objects,
        "cameras": sorted(cameras),
        "lights": sorted(lights),
        "hotspots": sorted(hotspots),
        "doors": sorted(doors),
        "layers": sorted(layers),
        "materials": sorted(used_materials),
        "images": images,
        "triangles": triangles,
        "meshes": len(tri_cache),
        "bounds": {"min": lo, "max": hi} if triangles else None,
        "layerBounds": layer_bounds,
        "defaultCamera": unscoped(scene.camera.name) if scene.camera else None,
    }


def _repo_relative(path: Path, repo_root: Path) -> str | None:
    try:
        return path.resolve().relative_to(repo_root.resolve()).as_posix()
    except ValueError:
        return None
