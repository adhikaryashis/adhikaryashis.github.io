"""export-glb: exports each environment scene (active scene only) to a raw GLB.

Runs on a throwaway copy of the session (never saved): other scenes and render-only
rig objects are removed and the ``~<env>`` scope suffixes are stripped so glTF node
names follow the conventions exactly (CAM_*, HOT_*, DOOR_*, LYR_*, LGT_*).
Output: assets/exports/<id>/<version>/<id>.glb
"""

from __future__ import annotations

import hashlib
from collections.abc import Callable
from typing import Any

from ..job import Job, JobError
from ..naming import scene_name, unscoped
from .common import blend_path, env_ids, load_env


def _export_one(job: Job, env_id: str, log: Callable[[str], None]) -> dict[str, Any]:
    import bpy

    from .. import lighting, project

    if not project.open_project(blend_path(job)):
        raise FileNotFoundError("assets/blender/studio.blend does not exist; run asset:build first")
    target = bpy.data.scenes.get(scene_name(env_id))
    if target is None:
        raise JobError(f"studio.blend has no scene {scene_name(env_id)}")
    for other in [s for s in bpy.data.scenes if s != target]:
        bpy.data.scenes.remove(other)
    if bpy.context.window is not None:
        bpy.context.window.scene = target
    render_only = [o for o in target.objects if o.get(lighting.RENDER_ONLY)]
    bpy.data.batch_remove(render_only)
    lighting.reset_for_export(target)

    _contract_extras_only(target)
    for obj in list(target.objects):
        clean = unscoped(obj.name)
        obj.name = clean
        if obj.name != clean:
            raise JobError(f"Name collision while exporting {env_id}: '{clean}' already exists")
        data = obj.data
        if data is not None and "~" in data.name:
            data.name = unscoped(data.name)

    env = load_env(job, env_id)
    relative = f"assets/exports/{env_id}/{env['version']}/{env_id}.glb"
    output = job.repo_path(relative)
    output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(output),
        export_format="GLB",
        use_active_scene=True,
        use_selection=False,
        use_visible=False,
        use_renderable=False,
        export_cameras=True,
        export_lights=True,
        export_extras=True,
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_draco_mesh_compression_enable=False,
        export_animations=False,
        export_hierarchy_full_collections=False,
        export_gpu_instances=False,
        export_import_convert_lighting_mode="SPEC",
    )
    data = output.read_bytes()
    log(f"{env_id}: exported {len(data)} bytes")
    return {
        "file": relative,
        "bytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
        "scene": target.name,
    }


#: Custom properties that are part of the runtime contract (exported as glTF extras).
OBJECT_EXTRAS = ("lightmap",)
SCENE_EXTRAS = ("lightmaps",)


def _contract_extras_only(scene: Any) -> None:
    """Strips build bookkeeping (studio_* etc.) so glTF extras carry only the lightmap contract."""
    import bpy

    def strip(block: Any, keep: tuple[str, ...]) -> None:
        for key in [k for k in block.keys() if k not in keep]:  # noqa: SIM118 — ID blocks need keys()
            del block[key]

    strip(scene, SCENE_EXTRAS)
    for obj in scene.objects:
        strip(obj, OBJECT_EXTRAS)
        if obj.data is not None:
            strip(obj.data, ())
    for material in bpy.data.materials:
        strip(material, ())
    if scene.world is not None:
        strip(scene.world, ())


def run(job: Job, log: Callable[[str], None]) -> dict[str, Any]:
    return {env_id: _export_one(job, env_id, log) for env_id in env_ids(job)}
