"""Reports Blender capabilities relevant to the pipeline (no scene changes)."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

import bpy

from ..job import Job


def run(job: Job, log: Callable[[str], None]) -> dict[str, Any]:
    log("probing Blender API")
    import addon_utils

    cycles_module = addon_utils.enable("cycles", default_set=True, persistent=True)
    checks: dict[str, Any] = {"cyclesAddon": cycles_module is not None}
    scene = bpy.context.scene
    for label, setter in (
        ("engineCycles", lambda: setattr(scene.render, "engine", "CYCLES")),
        ("viewAgX", lambda: setattr(scene.view_settings, "view_transform", "AgX")),
        ("viewKhronos", lambda: setattr(scene.view_settings, "view_transform", "Khronos PBR Neutral")),
        ("denoiseOidn", lambda: setattr(scene.cycles, "denoiser", "OPENIMAGEDENOISE")),
        ("webp", lambda: setattr(scene.render.image_settings, "file_format", "WEBP")),
    ):
        try:
            setter()
            checks[label] = True
        except Exception as error:  # noqa: BLE001
            checks[label] = str(error)
    import os

    material = bpy.data.materials.new("probe")
    material.use_nodes = True
    principled = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    principled_inputs = [i.name for i in principled.inputs]
    bpy.data.materials.remove(material)

    world = bpy.data.worlds.new("probe-world")
    world.use_nodes = True
    sky = world.node_tree.nodes.new("ShaderNodeTexSky")
    sky_types = [item.identifier for item in sky.bl_rna.properties["sky_type"].enum_items]
    sky_props = [p.identifier for p in sky.bl_rna.properties]
    bpy.data.worlds.remove(world)

    gltf_props = [p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties]
    cycles = bpy.context.scene.cycles
    view_transforms = [
        item.identifier
        for item in bpy.context.scene.view_settings.bl_rna.properties["view_transform"].enum_items
    ]
    cycles_prefs = bpy.context.preferences.addons["cycles"].preferences
    device_types = [
        item.identifier for item in cycles_prefs.bl_rna.properties["compute_device_type"].enum_items
    ]

    return {
        "blenderVersion": bpy.app.version_string,
        "background": bpy.app.background,
        "principledInputs": principled_inputs,
        "skyTypes": sky_types,
        "skyProperties": sky_props,
        "gltfExportProperties": gltf_props,
        "viewTransforms": view_transforms,
        "cyclesDenoisers": [i.identifier for i in cycles.bl_rna.properties["denoiser"].enum_items],
        "cyclesDeviceTypes": device_types,
        "renderEngines": [
            e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items
        ],
        "colorspaces": [
            item.identifier
            for item in bpy.types.ColorManagedInputColorspaceSettings.bl_rna.properties["name"].enum_items
        ],
        "cpuCount": os.cpu_count(),
        "checks": checks,
        "oidn": bool(getattr(bpy.app.build_options, "openimagedenoise", False)),
    }
