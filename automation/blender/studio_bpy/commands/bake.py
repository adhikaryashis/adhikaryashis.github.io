"""bake: Cycles path-traced lightmaps per LYR_ layer for the day and night presets.

For each environment:
  1. every bakeable mesh (opaque, not glass, not a lamp, not alpha foliage) gets its own mesh
     (instances are made single-user) and a second UV map "lightmap"; the charts of all meshes in
     one layer are packed together into one 0–1 atlas (TEXCOORD_1 in the export);
  2. diffuse direct + indirect light (sun, sky, practical lamps, emissive surfaces) is baked into a
     float image per (layer, preset), one layer at a time, then denoised with OIDN (compositor);
  3. raw maps are kept in assets/.work/bake/<id>/ so an interrupted bake resumes per layer;
  4. once every map exists, one intensity scale is chosen (brightest useful value → 1.0) and 16-bit
     linear PNGs are written to assets/exports/<id>/<version>/lightmaps/<layer>-<preset>.png;
  5. the contract custom properties are set (object ``lightmap``, scene ``lightmaps``) and
     studio.blend is saved (compressed, textures external).

The compute device is selectable (params ``device``: cpu, gpu or both; CPU is the default).
Low-resource settings: adaptive sampling 128–256, light tree,
4 bounces (2 glossy), no caustics, clamped indirect, Simplify texture limit 2K, persistent data
off, one layer in memory at a time.
"""

from __future__ import annotations

import hashlib
import json
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

from ..devices import use_device
from ..job import Job
from ..lightmap import (
    BAKE_LIGHTING,
    LIGHTMAP_UV,
    PRESETS,
    contract_property,
    layer_resolution,
    normalisation_scale,
    pack_rects,
    png16,
)
from ..lockfile import acquire, lock_path, make_backup, release
from ..naming import scope_of, unscoped
from .common import blend_path, env_ids, load_env, require_scene

DEFAULTS: dict[str, Any] = {
    "samples": 256,
    "minSamples": 128,
    "resolution": 1024,
    "largeResolution": 2048,
    "margin": 4,
    "resume": True,
    "device": "cpu",
    "presets": list(PRESETS),
}
NODE = "studio_lightmap"
# Layers whose texels sit next to light sources (lamp housings around bulbs) clip at 1.0 instead of
# setting the environment's intensity scale, so the room surfaces keep the full 16-bit range.
SELF_LIT_LAYERS = frozenset({"lighting"})
EXCLUDED_PREFIXES = ("MAT_glass__", "MAT_light__", "MAT_bulb__", "MAT_diffuser__", "MAT_planting__")


def _has_alpha(material: Any) -> bool:
    tree = material.node_tree
    if tree is None:
        return False
    return any(node.type == "BSDF_PRINCIPLED" and node.inputs["Alpha"].is_linked for node in tree.nodes)


def bakeable(obj: Any) -> bool:
    if obj.type != "MESH" or not obj.data.polygons:
        return False
    materials = [m for m in obj.data.materials if m is not None]
    if not materials:
        return False
    if any(m.name.startswith("MAT_planting__") or _has_alpha(m) for m in materials):
        return False  # alpha-masked leaf cards keep real-time lighting
    return not all(m.name.startswith(EXCLUDED_PREFIXES) for m in materials)


def layer_objects(scene: Any, env_id: str) -> dict[str, list[Any]]:
    """Layer id → bakeable mesh objects (the LYR_ collections of the scene)."""
    result: dict[str, list[Any]] = {}
    for collection in scene.collection.children:
        name = unscoped(collection.name)
        if not name.startswith("LYR_") or scope_of(collection.name) != env_id:
            continue
        objects = sorted((o for o in collection.objects if bakeable(o)), key=lambda o: o.name)
        if objects:
            result[name.removeprefix("LYR_")] = objects
    return result


def _make_single_user(obj: Any, env_id: str) -> None:
    name = f"LM_{unscoped(obj.name)}~{env_id}"
    if obj.data.name != name:
        mesh = obj.data.copy()
        mesh.name = name
        obj.data = mesh


def _charts(obj: Any) -> list[tuple[list[int], list[tuple[float, float]]]]:
    """Box-projection charts of one mesh: connected faces sharing a dominant axis and sign
    (object space, metres). Returns [(loop indices, projected (u, v) per loop)]."""
    mesh = obj.data
    polys = mesh.polygons
    axis_of = []
    for poly in polys:
        n = poly.normal
        a = max(range(3), key=lambda i: abs(n[i]))
        axis_of.append(a * 2 + (0 if n[a] >= 0 else 1))
    parent = list(range(len(polys)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    edge_faces: dict[tuple[int, int], list[int]] = {}
    for poly in polys:
        for key in poly.edge_keys:
            edge_faces.setdefault(key, []).append(poly.index)
    for faces in edge_faces.values():
        for a, b in zip(faces, faces[1:], strict=False):
            if axis_of[a] == axis_of[b]:
                ra, rb = find(a), find(b)
                if ra != rb:
                    parent[ra] = rb
    groups: dict[int, list[int]] = {}
    for poly in polys:
        groups.setdefault(find(poly.index), []).append(poly.index)
    verts, loops = mesh.vertices, mesh.loops
    charts = []
    for faces in groups.values():
        u_axis, v_axis = [(1, 2), (0, 2), (0, 1)][axis_of[faces[0]] // 2]
        loop_ids: list[int] = []
        uvs: list[tuple[float, float]] = []
        for f in faces:
            for li in polys[f].loop_indices:
                co = verts[loops[li].vertex_index].co
                loop_ids.append(li)
                uvs.append((co[u_axis], co[v_axis]))
        charts.append((loop_ids, uvs))
    return charts


def lightmap_uvs(objects: list[Any], resolution: int, margin_px: int) -> str:
    """Writes packed lightmap UVs (second UV map) for every object of one layer; returns a signature."""
    entries = []
    for obj in objects:
        for loop_ids, uvs in _charts(obj):
            us = [u for u, _ in uvs]
            vs = [v for _, v in uvs]
            u0, v0 = min(us), min(vs)
            entries.append(
                (obj.name, loop_ids, uvs, u0, v0, max(1e-4, max(us) - u0), max(1e-4, max(vs) - v0))
            )
    sizes = [(e[5], e[6]) for e in entries]
    _, side_guess = pack_rects(sizes, 0.0)
    margin = margin_px / resolution * side_guess * 1.15
    placements, side = pack_rects(sizes, margin)
    per_object: dict[str, list[float]] = {obj.name: [0.0] * (len(obj.data.loops) * 2) for obj in objects}
    for (name, loop_ids, uvs, u0, v0, _, _), place in zip(entries, placements, strict=True):
        flat = per_object[name]
        for li, (u, v) in zip(loop_ids, uvs, strict=True):
            du, dv = u - u0, v - v0
            if place.rotated:
                du, dv = dv, du
            flat[2 * li] = (place.x + du) / side
            flat[2 * li + 1] = (place.y + dv) / side
    digest = hashlib.sha1(f"{len(entries)}:{side:.6f}".encode())
    for obj in objects:
        mesh = obj.data
        while len(mesh.uv_layers) > 1 and mesh.uv_layers[-1].name != LIGHTMAP_UV:
            mesh.uv_layers.remove(mesh.uv_layers[-1])
        layer = mesh.uv_layers.get(LIGHTMAP_UV) or mesh.uv_layers.new(name=LIGHTMAP_UV)
        mesh.uv_layers[0].active_render = True
        layer.data.foreach_set("uv", per_object[obj.name])
        digest.update(obj.name.encode())
        digest.update(str(len(mesh.loops)).encode())
    return digest.hexdigest()[:16]


def configure(scene: Any, samples: int, min_samples: int, device: str = "cpu") -> None:
    scene.render.engine = "CYCLES"
    cycles = scene.cycles
    cycles.device = "CPU" if device == "cpu" else "GPU"
    cycles.samples = samples
    cycles.use_adaptive_sampling = True
    cycles.adaptive_min_samples = min_samples
    cycles.adaptive_threshold = 0.02
    cycles.use_light_tree = True
    cycles.max_bounces = 4
    cycles.diffuse_bounces = 4
    cycles.glossy_bounces = 2
    cycles.transmission_bounces = 4
    cycles.transparent_max_bounces = 8
    cycles.caustics_reflective = False
    cycles.caustics_refractive = False
    cycles.sample_clamp_indirect = 6.0
    cycles.use_denoising = False  # the bake is denoised separately with OIDN
    scene.render.use_simplify = True
    cycles.texture_limit_render = "2048"
    scene.render.use_persistent_data = False
    scene.render.threads_mode = "AUTO"


def _open_glazing(scene: Any, open_: bool) -> None:
    """Glass panes let light through during the bake. With refractive caustics off, Cycles drops
    sun and sky light refracted by glass onto diffuse surfaces, so panes are hidden from every
    ray type while baking (as the Cycles posters do) and restored afterwards."""
    for obj in scene.objects:
        materials = obj.data.materials if obj.type == "MESH" else []
        if not materials or not all(m is not None and m.name.startswith("MAT_glass__") for m in materials):
            continue
        for flag in ("visible_diffuse", "visible_glossy", "visible_transmission", "visible_shadow"):
            setattr(obj, flag, not open_)


def _set_targets(objects: list[Any], image: Any) -> None:
    """Adds (image) or removes (None) the bake target node in every material of ``objects``."""
    seen: set[str] = set()
    for obj in objects:
        mesh = obj.data
        mesh.uv_layers.active_index = mesh.uv_layers.find(LIGHTMAP_UV) if image is not None else 0
        for material in mesh.materials:
            if material is None or material.name in seen:
                continue
            seen.add(material.name)
            tree = material.node_tree
            node = tree.nodes.get(NODE)
            if image is None:
                if node is not None:
                    tree.nodes.remove(node)
                continue
            if node is None:
                node = tree.nodes.new("ShaderNodeTexImage")
                node.name = NODE
                node.location = (-1200, -600)
            node.image = image
            tree.nodes.active = node


def denoise(raw: Path, out: Path, size: int) -> None:
    """OIDN through the compositor of a throwaway scene (HDR in, 32-bit EXR out)."""
    import bpy

    scene = bpy.data.scenes.new("__lightmap_denoise")
    tree = bpy.data.node_groups.new("__lightmap_denoise", "CompositorNodeTree")
    image = bpy.data.images.load(str(raw), check_existing=False)
    try:
        scene.render.engine = "BLENDER_WORKBENCH"
        scene.render.resolution_x = scene.render.resolution_y = size
        scene.render.resolution_percentage = 100
        scene.view_settings.view_transform = "Standard"
        scene.compositing_node_group = tree
        tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        source = tree.nodes.new("CompositorNodeImage")
        source.image = image
        node = tree.nodes.new("CompositorNodeDenoise")
        if "HDR" in node.inputs:
            node.inputs["HDR"].default_value = True
        output = tree.nodes.new("NodeGroupOutput")
        tree.links.new(source.outputs[0], node.inputs["Image"])
        tree.links.new(node.outputs[0], output.inputs[0])
        scene.render.image_settings.file_format = "OPEN_EXR"
        scene.render.image_settings.color_depth = "32"
        scene.render.filepath = str(out)
        bpy.ops.render.render(write_still=True, scene=scene.name)
    finally:
        bpy.data.images.remove(image)
        bpy.data.scenes.remove(scene)
        bpy.data.node_groups.remove(tree)


def read_rgba(path: Path) -> Any:
    import bpy
    import numpy as np

    image = bpy.data.images.load(str(path), check_existing=False)
    w, h = image.size
    pixels = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    return pixels.reshape(h, w, 4)


def _bake_one(scene: Any, objects: list[Any], resolution: int, margin: int, raw: Path) -> float:
    import bpy

    image = bpy.data.images.new(f"__bake_{raw.stem}", resolution, resolution, alpha=True, float_buffer=True)
    image.colorspace_settings.name = "Linear Rec.709"
    image.generated_color = (0.0, 0.0, 0.0, 0.0)
    _set_targets(objects, image)
    view_layer = scene.view_layers[0]
    for obj in scene.objects:
        obj.select_set(False, view_layer=view_layer)
    for obj in objects:
        obj.select_set(True, view_layer=view_layer)
    view_layer.objects.active = objects[0]
    bake = scene.render.bake
    bake.margin = margin
    bake.margin_type = "EXTEND"
    bake.use_clear = True
    bake.target = "IMAGE_TEXTURES"
    started = time.time()
    try:
        with bpy.context.temp_override(
            scene=scene,
            view_layer=view_layer,
            active_object=objects[0],
            object=objects[0],
            selected_objects=objects,
            selected_editable_objects=objects,
        ):
            bpy.ops.object.bake(
                type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=margin, use_clear=True
            )
        seconds = time.time() - started
        raw.parent.mkdir(parents=True, exist_ok=True)
        image.filepath_raw = str(raw)
        image.file_format = "OPEN_EXR"
        image.save()
    finally:
        bpy.data.images.remove(image)
        _set_targets(objects, None)
        for obj in objects:
            obj.select_set(False, view_layer=view_layer)
    return seconds


def _bake_env(job: Job, env_id: str, params: dict[str, Any], log: Callable[[str], None]) -> dict[str, Any]:
    import numpy as np

    from .. import lighting
    from ..presets import get_preset

    env = load_env(job, env_id)
    scene = require_scene(env_id)
    work = job.repo_root / "assets" / ".work" / "bake" / env_id
    work.mkdir(parents=True, exist_ok=True)
    state_file = work / "state.json"
    state = json.loads(state_file.read_text("utf-8")) if state_file.exists() and params["resume"] else {}
    layers = layer_objects(scene, env_id)
    if params.get("layers"):
        layers = {k: v for k, v in layers.items() if k in params["layers"]}
    log(f"{env_id}: layers {', '.join(f'{k} ({len(v)})' for k, v in layers.items())}")
    for objects in layers.values():
        for obj in objects:
            _make_single_user(obj, env_id)
    windows = json.loads(scene.get("studio_windows", "[]"))
    bearing = float(scene.get("studio_glazing_bearing", 0.0))
    timings: dict[str, float] = {}
    meta: dict[str, Any] = {}
    force = {str(f) for f in params.get("force") or []}
    _open_glazing(scene, True)
    for layer, objects in layers.items():
        resolution = layer_resolution(layer, int(params["resolution"]), int(params["largeResolution"]))
        signature = lightmap_uvs(objects, resolution, int(params["margin"]))
        meta[layer] = {"resolution": resolution, "objects": len(objects), "uv": signature}
        for preset in params["presets"]:
            key = f"{layer}-{preset}"
            denoised = work / f"{key}.dn.exr"
            done = state.get(key)
            # ``force`` re-bakes maps made before the open-glazing fix; maps already re-baked
            # with open glazing are kept, so an interrupted forced bake resumes.
            forced = bool(force & {key, layer, preset}) and (done or {}).get("glazing") != "open"
            if (
                done
                and not forced
                and done.get("uv") == signature
                and done.get("resolution") == resolution
                and denoised.exists()
            ):
                log(f"  {key}: resumed (already baked)")
                continue
            lighting.apply_preset(
                scene, env_id, get_preset(BAKE_LIGHTING[preset]), job.repo_root, bearing, windows
            )
            configure(scene, int(params["samples"]), int(params["minSamples"]), str(params["device"]))
            raw = work / f"{key}.exr"
            timings[key] = round(_bake_one(scene, objects, resolution, int(params["margin"]), raw), 1)
            denoise(raw, denoised, resolution)
            state[key] = {
                "uv": signature,
                "resolution": resolution,
                "seconds": timings[key],
                "glazing": "open",
                "device": params["device"],
            }
            state_file.write_text(json.dumps(state, indent=2), "utf-8")
            log(f"  {key}: {resolution}px in {timings[key]}s")

    _open_glazing(scene, False)
    # One intensity for the whole environment, then 16-bit linear PNGs (top row first).
    maps: dict[str, Any] = {}
    percentiles: list[float] = []
    self_lit: list[float] = []
    for layer in layers:
        for preset in params["presets"]:
            rgb = np.clip(read_rgba(work / f"{layer}-{preset}.dn.exr")[:, :, :3], 0.0, None)
            coverage = read_rgba(work / f"{layer}-{preset}.exr")[:, :, 3] > 0.5
            covered = rgb.max(axis=2)[coverage]
            value = float(np.percentile(covered, 99.5)) if covered.size else 0.0
            (self_lit if layer in SELF_LIT_LAYERS else percentiles).append(value)
            maps[f"{layer}-{preset}"] = rgb
    scale = normalisation_scale(percentiles or self_lit)
    out_dir = job.repo_path(f"assets/exports/{env_id}/{env['version']}/lightmaps")
    out_dir.mkdir(parents=True, exist_ok=True)
    written = []
    for key, rgb in maps.items():
        data = np.round(np.clip(rgb / scale, 0.0, 1.0)[::-1] * 65535.0).astype(">u2")
        h, w, _ = data.shape
        target = out_dir / f"{key}.png"
        target.write_bytes(png16(w, h, data.tobytes()))
        written.append({"file": target.relative_to(job.repo_root).as_posix(), "bytes": target.stat().st_size})
    for layer, objects in layers.items():
        for obj in objects:
            obj["lightmap"] = layer
    scene["lightmaps"] = contract_property(list(layers), scale)
    scene.cycles.device = "CPU"  # the saved file must not depend on this machine's GPU
    lighting.apply_preset(
        scene, env_id, get_preset(env["lighting"]["default"]), job.repo_root, bearing, windows
    )
    log(f"{env_id}: intensity {scale:.4f}; wrote {len(written)} lightmaps")
    return {"layers": meta, "intensity": scale, "lightmaps": written, "bakeSeconds": timings}


def run(job: Job, log: Callable[[str], None]) -> dict[str, Any]:
    from .. import project

    params = {**DEFAULTS, **job.params}
    for preset in params["presets"]:
        if preset not in PRESETS:
            raise ValueError(f"Unknown lightmap preset '{preset}'")
    blend = blend_path(job)
    lock = lock_path(job.repo_root)
    owner = f"job:{job.job_id}"
    acquire(lock, owner, stale_after=float(params.get("lockStaleSeconds", 12 * 3600)))
    try:
        backup = make_backup(blend, job.repo_root / "assets" / ".work" / "backups")
        if not project.open_project(blend):
            raise FileNotFoundError("assets/blender/studio.blend does not exist; run asset:build first")
        compute = use_device(str(params["device"]))
        log(f"device: {compute['device']} {compute['backend'] or ''} {', '.join(compute['names'])}")
        results = {}
        for env_id in env_ids(job):
            results[env_id] = _bake_env(job, env_id, params, log)
            project.save_project(blend)
            log(f"{env_id}: saved studio.blend")
        return {
            "backup": backup.relative_to(job.repo_root).as_posix() if backup else None,
            "compute": compute,
            "environments": results,
        }
    finally:
        release(lock, owner)
