"""Practical lights, HDRI worlds and per-preset render rigs (bpy).

Exported lights are the practical fixtures (LGT_<group>_<name>, point/spot →
KHR_lights_punctual). Everything that only exists for Cycles posters — the sun
lamp, window light portals — lives in the RIG_render collection and is tagged
``studio_render_only`` so the export job removes it.
"""

from __future__ import annotations

import contextlib
import json
import math
from pathlib import Path
from typing import Any

import bpy
from mathutils import Matrix, Vector

from .colour import kelvin_to_linear
from .geometry import (
    bearing_to_blender_direction,
    direction_to_equirect_uv,
    equirect_uv_to_direction,
    world_rotation_for_sun,
)
from .materials import set_emission_scale
from .presets import RenderPreset

RENDER_ONLY = "studio_render_only"
BASE_POWER = "studio_base_power"


def practical_light(
    name: str,
    spec: Any,
    collection: bpy.types.Collection,
    parent: bpy.types.Object | None,
    item_matrix: Matrix,
) -> bpy.types.Object:
    """Creates a point/spot light from a furniture LightSpec, placed in world space."""
    data = bpy.data.lights.get(name) or bpy.data.lights.new(name, spec.kind)
    if data.type != spec.kind:
        data.type = spec.kind
    data.energy = spec.power
    data.color = kelvin_to_linear(spec.kelvin)
    data.shadow_soft_size = spec.radius
    if spec.kind == "SPOT":
        data.spot_size = math.radians(spec.spot_deg)
        data.spot_blend = 0.6
    data[BASE_POWER] = spec.power
    obj = bpy.data.objects.new(name, data)
    world = item_matrix @ Matrix.Translation(Vector(spec.local))
    obj.matrix_world = world
    if spec.direction is not None:
        obj.rotation_euler = Vector(spec.direction).to_track_quat("-Z", "Y").to_euler()
    collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_world.inverted()
    return obj


def uplight(
    name: str,
    location: tuple[float, float, float],
    power: float,
    kelvin: float,
    collection: bpy.types.Collection,
    parent: bpy.types.Object | None,
) -> bpy.types.Object:
    data = bpy.data.lights.new(name, "SPOT")
    data.energy = power
    data.color = kelvin_to_linear(kelvin)
    data.spot_size = math.radians(50)
    data.spot_blend = 0.8
    data.shadow_soft_size = 0.05
    data[BASE_POWER] = power
    obj = bpy.data.objects.new(name, data)
    obj.location = location
    obj.rotation_euler = (math.pi, 0.0, 0.0)  # point straight up
    collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


# --- HDRI worlds ------------------------------------------------------------------------------------


def hdri_path(repo_root: Path, preset_id: str, resolution: str = "2k") -> Path:
    return repo_root / "assets" / "source" / "hdri" / preset_id / f"{resolution}.hdr"


def find_sun_uv(image: bpy.types.Image) -> tuple[float, float] | None:
    """Brightest region of an equirectangular HDRI (upper hemisphere) → (u, v), or None."""
    import numpy as np

    width, height = image.size
    if width == 0 or height == 0:
        return None
    pixels = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    rgb = pixels.reshape(height, width, 4)[:, :, :3]
    luminance = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    upper = luminance[height // 2 :, :]
    index = int(np.argmax(upper))
    row, col = divmod(index, width)
    peak = float(upper[row, col])
    median = float(np.median(upper))
    if peak < max(20.0, median * 50):  # no distinct sun (overcast, dusk or night)
        return None
    return ((col + 0.5) / width, (height // 2 + row + 0.5) / height)


def ensure_world(
    name: str, repo_root: Path, preset_id: str
) -> tuple[bpy.types.World, tuple[float, float] | None]:
    world = bpy.data.worlds.get(name) or bpy.data.worlds.new(name)
    with contextlib.suppress(AttributeError):  # always node-based in newer Blender
        world.use_nodes = True
    tree = world.node_tree
    tree.nodes.clear()
    coords = tree.nodes.new("ShaderNodeTexCoord")
    mapping = tree.nodes.new("ShaderNodeMapping")
    mapping.name = "studio_mapping"
    env = tree.nodes.new("ShaderNodeTexEnvironment")
    env.name = "studio_hdri"
    background = tree.nodes.new("ShaderNodeBackground")
    background.name = "studio_background"
    output = tree.nodes.new("ShaderNodeOutputWorld")
    tree.links.new(coords.outputs["Generated"], mapping.inputs["Vector"])
    tree.links.new(mapping.outputs["Vector"], env.inputs["Vector"])
    tree.links.new(env.outputs["Color"], background.inputs["Color"])
    tree.links.new(background.outputs["Background"], output.inputs["Surface"])
    path = hdri_path(repo_root, preset_id)
    sun_uv = None
    if path.exists():
        image = bpy.data.images.load(str(path), check_existing=True)
        image.colorspace_settings.name = "Linear Rec.709"
        env.image = image
        cached = image.get("studio_sun_uv")
        if cached is None:
            found = find_sun_uv(image)
            image["studio_sun_uv"] = json.dumps(found)
            sun_uv = found
        else:
            sun_uv = json.loads(cached)
            sun_uv = tuple(sun_uv) if sun_uv else None
    world["studio_preset"] = preset_id
    return world, sun_uv


def dim_visible_sky(world: bpy.types.World, factor: float) -> None:
    """Darkens the sky seen directly, through glazing or in reflections; diffuse light is unchanged.

    ``ensure_world`` rebuilds the node tree for every preset, so this never accumulates.
    """
    tree = world.node_tree
    background = tree.nodes["studio_background"]
    strength = background.inputs["Strength"].default_value
    path = tree.nodes.new("ShaderNodeLightPath")
    mix = tree.nodes.new("ShaderNodeMapRange")
    mix.inputs["To Min"].default_value = strength * factor
    mix.inputs["To Max"].default_value = strength
    tree.links.new(path.outputs["Is Diffuse Ray"], mix.inputs["Value"])
    tree.links.new(mix.outputs["Result"], background.inputs["Strength"])


def _rig_collection(scene: bpy.types.Scene, env_id: str) -> bpy.types.Collection:
    name = f"RIG_render~{env_id}"
    collection = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if collection.name not in scene.collection.children:
        scene.collection.children.link(collection)
    return collection


def _clear_rig(collection: bpy.types.Collection) -> None:
    for obj in list(collection.objects):
        data = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        if data is not None and data.users == 0:
            bpy.data.lights.remove(data)


def apply_preset(
    scene: bpy.types.Scene,
    env_id: str,
    preset: RenderPreset,
    repo_root: Path,
    glazing_bearing: float,
    windows: list[dict[str, Any]],
) -> dict[str, Any]:
    """Configures world, sun, portals, practicals and emissive levels for one preset."""
    world, sun_uv = ensure_world(f"WRL_{env_id}", repo_root, preset.id)
    scene.world = world
    bearing = glazing_bearing + preset.bearing_offset
    mapping = world.node_tree.nodes["studio_mapping"]
    background = world.node_tree.nodes["studio_background"]
    background.inputs["Strength"].default_value = preset.world_strength
    rotation = world_rotation_for_sun(tuple(sun_uv), bearing) if sun_uv and preset.align_sun else 0.0
    mapping.inputs["Rotation"].default_value = (0.0, 0.0, rotation)

    rig = _rig_collection(scene, env_id)
    _clear_rig(rig)
    sun_info: dict[str, Any] = {"lamp": False}
    if preset.sun_strength > 0:
        elevation = preset.sun_elevation
        if sun_uv and preset.align_sun:
            d = equirect_uv_to_direction(*sun_uv)
            elevation = math.degrees(math.asin(max(-1.0, min(1.0, d[2]))))
            elevation = max(4.0, min(60.0, elevation))
        direction = bearing_to_blender_direction(bearing, elevation)
        data = bpy.data.lights.new(f"RIG_sun~{env_id}", "SUN")
        data.energy = preset.sun_strength
        data.color = kelvin_to_linear(preset.sun_kelvin)
        data.angle = math.radians(0.8)
        sun = bpy.data.objects.new(f"RIG_sun~{env_id}", data)
        sun.rotation_euler = Vector(direction).to_track_quat("Z", "Y").to_euler()
        sun[RENDER_ONLY] = True
        rig.objects.link(sun)
        sun_info = {
            "lamp": True,
            "bearing": bearing,
            "elevation": elevation,
            "uv": direction_to_equirect_uv(direction),
        }

    for index, window in enumerate(windows):
        data = bpy.data.lights.new(f"RIG_portal-{index + 1}~{env_id}", "AREA")
        data.shape = "RECTANGLE"
        data.size = window["width"]
        data.size_y = window["height"]
        if hasattr(data, "cycles"):
            data.cycles.is_portal = True
        portal = bpy.data.objects.new(data.name, data)
        normal = Vector(window["normal"])
        portal.location = Vector(window["center"]) - normal * 0.15
        # Area lights emit along local -Z; portals must face into the room (local +Y up).
        portal.rotation_euler = normal.to_track_quat("-Z", "Y").to_euler()
        portal[RENDER_ONLY] = True
        rig.objects.link(portal)

    for obj in scene.objects:
        if obj.type == "LIGHT" and BASE_POWER in obj.data:
            obj.data.energy = float(obj.data[BASE_POWER]) * preset.practicals
            obj.hide_render = preset.practicals <= 0
    set_emission_scale(preset.emissive)
    view = scene.view_settings
    if hasattr(view, "use_white_balance"):
        view.use_white_balance = preset.white_balance < 6400
        if view.use_white_balance:
            view.white_balance_temperature = preset.white_balance
            view.white_balance_tint = 0.0
    return {"preset": preset.id, "worldRotation": rotation, "sun": sun_info, "hdriSunFound": bool(sun_uv)}


def reset_for_export(scene: bpy.types.Scene) -> None:
    """Restores authored light levels and emission (preset-independent export)."""
    for obj in scene.objects:
        if obj.type == "LIGHT" and BASE_POWER in obj.data:
            obj.data.energy = float(obj.data[BASE_POWER])
            obj.hide_render = False
    set_emission_scale(1.0)
