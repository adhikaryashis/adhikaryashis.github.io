"""Principled-BSDF material builder restricted to glTF-exportable node setups.

Library materials (assets/materials/library.json) become MAT_<slot>__<id> with:
  UV Map → Mapping (scale 1/tileSize → KHR_texture_transform) → Image Texture
  baseColor (sRGB)            → Base Color
  normal (Non-Color)          → Normal Map (strength = normalScale) → Normal
  orm (Non-Color) → Separate Color: G → Roughness, B → Metallic, R → glTF Material Output.Occlusion
Materials are datablocks with fake users (the LIB_materials set) shared by every scene.
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import bpy

from .colour import hex_to_linear, kelvin_to_linear
from .naming import material_name

GLTF_OUTPUT_GROUP = "glTF Material Output"
LIB_TAG = "studio_lib"


def _gltf_output_group() -> bpy.types.NodeTree:
    group = bpy.data.node_groups.get(GLTF_OUTPUT_GROUP)
    if group is None:
        group = bpy.data.node_groups.new(GLTF_OUTPUT_GROUP, "ShaderNodeTree")
        group.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
        group.use_fake_user = True
    return group


def _load_image(path: Path, colorspace: str) -> bpy.types.Image:
    image = bpy.data.images.load(str(path), check_existing=True)
    image.colorspace_settings.name = colorspace
    return image


def _reset(material: bpy.types.Material) -> tuple[bpy.types.NodeTree, Any, Any]:
    material.use_nodes = True
    tree = material.node_tree
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    output.location = (600, 0)
    bsdf = tree.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (300, 0)
    tree.links.new(bsdf.outputs["BSDF"], output.inputs["Surface"])
    return tree, bsdf, output


def _get_or_new(name: str) -> bpy.types.Material:
    material = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    material.use_fake_user = True
    material[LIB_TAG] = True
    return material


def _textures(
    tree: bpy.types.NodeTree,
    bsdf: Any,
    folder: Path,
    tile: float,
    tint: tuple[float, float, float],
    normal_scale: float = 1.0,
    alpha_mask: bool = False,
    emission_from_color: float = 0.0,
) -> bool:
    """Wires baseColor / normal / orm maps from ``folder`` into ``bsdf`` (glTF-exportable).

    ``alpha_mask``: baseColor.png's alpha → Round → Alpha (exported as alphaMode MASK, cutoff 0.5).
    ``emission_from_color``: the colour map also drives emission at that strength (backlit stone).
    """
    color_file = folder / ("baseColor.png" if alpha_mask else "baseColor.jpg")
    maps = {"baseColor": color_file, "normal": folder / "normal.jpg", "orm": folder / "orm.jpg"}
    available = {key: path for key, path in maps.items() if path.exists()}
    if not available:
        return False
    uv = tree.nodes.new("ShaderNodeUVMap")
    uv.location = (-900, 0)
    uv.uv_map = "UVMap"
    mapping = tree.nodes.new("ShaderNodeMapping")
    mapping.location = (-700, 0)
    mapping.vector_type = "POINT"
    mapping.inputs["Scale"].default_value = (1.0 / tile, 1.0 / tile, 1.0)
    tree.links.new(uv.outputs["UV"], mapping.inputs["Vector"])

    def image_node(key: str, colorspace: str, y: float) -> Any:
        node = tree.nodes.new("ShaderNodeTexImage")
        node.location = (-400, y)
        node.image = _load_image(available[key], colorspace)
        node.interpolation = "Linear"
        tree.links.new(mapping.outputs["Vector"], node.inputs["Vector"])
        return node

    if "baseColor" in available:
        color = image_node("baseColor", "sRGB", 300)
        source = color.outputs["Color"]
        if tint != (1.0, 1.0, 1.0):
            # glTF multiplies baseColorFactor × texture; the exporter reads a Mix(Multiply) node.
            mix = tree.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.location = (-100, 300)
            mix.inputs["Factor"].default_value = 1.0
            tree.links.new(color.outputs["Color"], mix.inputs["A"])
            mix.inputs["B"].default_value = (*tint, 1.0)
            source = mix.outputs["Result"]
        tree.links.new(source, bsdf.inputs["Base Color"])
        if alpha_mask:
            cutoff = tree.nodes.new("ShaderNodeMath")
            cutoff.operation = "ROUND"
            cutoff.location = (-100, 500)
            tree.links.new(color.outputs["Alpha"], cutoff.inputs[0])
            tree.links.new(cutoff.outputs["Value"], bsdf.inputs["Alpha"])
        if emission_from_color > 0:
            tree.links.new(color.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = emission_from_color
    if "orm" in available:
        orm = image_node("orm", "Non-Color", 0)
        separate = tree.nodes.new("ShaderNodeSeparateColor")
        separate.location = (-100, 0)
        tree.links.new(orm.outputs["Color"], separate.inputs["Color"])
        tree.links.new(separate.outputs["Green"], bsdf.inputs["Roughness"])
        tree.links.new(separate.outputs["Blue"], bsdf.inputs["Metallic"])
        occlusion = tree.nodes.new("ShaderNodeGroup")
        occlusion.node_tree = _gltf_output_group()
        occlusion.location = (300, -400)
        tree.links.new(separate.outputs["Red"], occlusion.inputs["Occlusion"])
    if "normal" in available:
        normal = image_node("normal", "Non-Color", -300)
        normal_map = tree.nodes.new("ShaderNodeNormalMap")
        normal_map.location = (-100, -300)
        normal_map.inputs["Strength"].default_value = normal_scale
        tree.links.new(normal.outputs["Color"], normal_map.inputs["Color"])
        tree.links.new(normal_map.outputs["Normal"], bsdf.inputs["Normal"])
    return True


def library_material(slot: str, definition: dict[str, Any], textures_root: Path) -> bpy.types.Material:
    """Builds (or rebuilds) MAT_<slot>__<id> from a library definition."""
    material = _get_or_new(material_name(slot, definition["id"]))
    tree, bsdf, _ = _reset(material)
    pbr = definition["pbr"]
    tint = hex_to_linear(pbr.get("color", "#ffffff"))
    bsdf.inputs["Base Color"].default_value = (*tint, 1.0)
    bsdf.inputs["Roughness"].default_value = pbr["roughness"]
    bsdf.inputs["Metallic"].default_value = pbr["metalness"]
    if pbr.get("clearcoat"):
        bsdf.inputs["Coat Weight"].default_value = pbr["clearcoat"]
        bsdf.inputs["Coat Roughness"].default_value = pbr.get("clearcoatRoughness", 0.1)
    if pbr.get("sheen"):
        bsdf.inputs["Sheen Weight"].default_value = pbr["sheen"]
        bsdf.inputs["Sheen Roughness"].default_value = pbr.get("sheenRoughness", 0.5)
        sheen = hex_to_linear(pbr.get("sheenColor", "#ffffff"))
        bsdf.inputs["Sheen Tint"].default_value = (*sheen, 1.0)
    if pbr.get("anisotropy"):
        bsdf.inputs["Anisotropic"].default_value = pbr["anisotropy"]

    _textures(
        tree,
        bsdf,
        textures_root / definition["id"],
        float(pbr.get("tileSizeMeters", 1.0)),
        tint,
        float(pbr.get("normalScale", 1.0)),
    )
    material["studio_library_id"] = definition["id"]
    material["studio_tile_m"] = float(pbr.get("tileSizeMeters", 1.0))
    material.diffuse_color = (*hex_to_linear(definition["swatch"]), 1.0)
    return material


# --- Fixed (non-swappable) materials ---------------------------------------------------------

FIXED: dict[str, dict[str, Any]] = {
    "MAT_glass__clear": {"color": "#f4f6f5", "roughness": 0.02, "transmission": 1.0, "ior": 1.5},
    # Glow strips (back bar, coves, linear pendants, the dining vault's hidden line).
    "MAT_light__warm": {"color": "#fff4e0", "roughness": 0.5, "emission_k": 2800, "emission": 6.0},
    # Lamp shades and globes: frosted, transmissive opal with a faint glow when lit.
    "MAT_diffuser__opal": {
        "color": "#fbf4e8",
        "roughness": 0.38,
        "transmission": 1.0,
        "ior": 1.46,
        "emission_k": 2700,
        "emission": 1.2,
    },
    # Lamp bulbs: the bright emitter behind the diffuser.
    "MAT_bulb__warm": {"color": "#fffaf0", "roughness": 0.3, "emission_k": 2700, "emission": 30.0},
    # Leaf cards (CC0 ambientCG LeafSet022): alpha-masked, double-sided.
    "MAT_planting__foliage": {
        "color": "#c9d2b4",
        "roughness": 0.55,
        "sheen": 0.25,
        "textures": "leaf-card",
        "tile": 1.0,
        "alpha": True,
    },
    "MAT_bark__olive": {"color": "#b8b0a2", "roughness": 0.85, "textures": "olive-bark", "tile": 0.8},
    "MAT_onyx__honey": {
        "color": "#ffffff",
        "roughness": 0.1,
        "coat": 0.4,
        "textures": "honey-onyx",
        "tile": 0.8,
        "emission_from_color": 0.9,
    },
    "MAT_ceramic__stoneware": {"color": "#d9d2c5", "roughness": 0.45, "coat": 0.2},
    "MAT_art__canvas": {"color": "#b9a58a", "roughness": 0.9},
    "MAT_soil__earth": {"color": "#4a3d31", "roughness": 0.95},
    "MAT_water__still": {"color": "#1c2624", "roughness": 0.04},
}


def fixed_material(name: str, library: dict[str, dict[str, Any]], textures_root: Path) -> bpy.types.Material:
    if name == "MAT_paving__travertine":
        return library_material("paving", library["travertine"], textures_root)
    spec = FIXED.get(name)
    if spec is None:
        raise ValueError(f"No fixed material named {name}")
    material = _get_or_new(name)
    tree, bsdf, _ = _reset(material)
    color = hex_to_linear(spec["color"])
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = spec["roughness"]
    bsdf.inputs["Metallic"].default_value = 0.0
    if "textures" in spec:
        _textures(
            tree,
            bsdf,
            textures_root / spec["textures"],
            float(spec.get("tile", 1.0)),
            color,
            alpha_mask=bool(spec.get("alpha")),
            emission_from_color=float(spec.get("emission_from_color", 0.0)),
        )
        if spec.get("emission_from_color"):
            material["studio_base_emission"] = float(spec["emission_from_color"])
    material.use_backface_culling = False
    if "transmission" in spec:
        bsdf.inputs["Transmission Weight"].default_value = spec["transmission"]
        bsdf.inputs["IOR"].default_value = spec["ior"]
    if "emission" in spec:
        bsdf.inputs["Emission Color"].default_value = (*kelvin_to_linear(spec["emission_k"]), 1.0)
        bsdf.inputs["Emission Strength"].default_value = spec["emission"]
        material["studio_base_emission"] = spec["emission"]
    if "sheen" in spec:
        bsdf.inputs["Sheen Weight"].default_value = spec["sheen"]
    if "coat" in spec:
        bsdf.inputs["Coat Weight"].default_value = spec["coat"]
    material.diffuse_color = (*color, 1.0)
    return material


def resolve(
    name: str, library: dict[str, dict[str, Any]], textures_root: Path, cache: dict[str, bpy.types.Material]
) -> bpy.types.Material:
    """Builds a material by its MAT_<slot>__<variant> name (library variant or fixed)."""
    if name in cache:
        return cache[name]
    slot, variant = name[4:].split("__", 1)
    if name in FIXED or name == "MAT_paving__travertine":
        material = fixed_material(name, library, textures_root)
    elif variant in library:
        material = library_material(slot, library[variant], textures_root)
    else:
        raise ValueError(f"Unknown material {name}")
    cache[name] = material
    return material


def set_emission_scale(scale: float) -> None:
    """Scales every emissive studio material from its base strength (render presets)."""
    for material in bpy.data.materials:
        base = material.get("studio_base_emission")
        if base is None or not material.node_tree:
            continue
        for node in material.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED":
                node.inputs["Emission Strength"].default_value = float(base) * scale


def degrees(value: float) -> float:
    return math.radians(value)
