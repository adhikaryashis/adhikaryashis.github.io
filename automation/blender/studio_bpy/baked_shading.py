"""Baked-lightmap shading for EEVEE (stills and fly-throughs), shared by render and flythrough.

Every mesh with the custom property ``lightmap = "<layer>"`` gets a per-(material, layer) copy of
its materials: base colour × lightmap (second UV map) drives emission at the preset's strength,
and the Principled base colour is set to black, so live lights add only speculars on top of the
baked diffuse light (no double lighting). Unbaked foliage, glass and lamps keep their materials.
The raw denoised maps in assets/.work/bake/<id>/ are used (linear, unnormalised).
"""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Any

from .job import JobError
from .lightmap import LIGHTMAP_UV, preset_lightmap

EMITTERS = ("MAT_light__", "MAT_bulb__", "MAT_diffuser__", "MAT_glass__", "MAT_planting__")
IMAGE_NODE = "studio_baked"
SELF_NODE = "studio_self_emission"
#: Share of the measured illuminant cast the view white balance removes, per lightmap. Day light
#: inside is sky-blue; night light is lamp light bounced off warm surfaces (≈ 2000 K); some
#: warmth is kept at night on purpose.
WHITE_BALANCE_AMOUNT = {"day": 0.8, "night": 0.55}
#: Share of the residual cast seen by the camera that ``correct_cast`` removes.
CAST_AMOUNT = {"day": 0.75, "night": 0.4}
#: Layers whose light describes the room's illuminant (lamp housings and small decor excluded).
#: World light kept for surfaces (camera rays still see the full sky). The bake already holds the
#: sky's diffuse light; without probes EEVEE would also reflect the open sky off every indoor
#: surface, a grey-blue veil over the baked albedo.
WORLD_LIGHT = 0.05
ILLUMINANT_LAYERS = ("floor", "walls", "ceiling", "structure", "furniture")
GLASS = "MAT_glass__"


def _baked_material(material: Any, layer: str, cache: dict[tuple[str, str], Any]) -> Any:
    key = (material.name, layer)
    if key in cache:
        return cache[key]
    copy = material.copy()
    copy.name = f"BAKED_{material.name}_{layer}"
    tree = copy.node_tree
    bsdf = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        cache[key] = material
        return material
    base = bsdf.inputs["Base Color"]
    source = base.links[0].from_socket if base.is_linked else None
    uv = tree.nodes.new("ShaderNodeUVMap")
    uv.uv_map = LIGHTMAP_UV
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.name = IMAGE_NODE
    tex.interpolation = "Linear"
    tex.extension = "EXTEND"
    tree.links.new(uv.outputs["UV"], tex.inputs["Vector"])
    mix = tree.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    if source is not None:
        tree.links.new(source, mix.inputs["A"])
        for link in list(base.links):
            tree.links.remove(link)
    else:
        mix.inputs["A"].default_value = base.default_value[:]
    tree.links.new(tex.outputs["Color"], mix.inputs["B"])
    base.default_value = (0.0, 0.0, 0.0, 1.0)
    emission = bsdf.inputs["Emission Color"]
    own = emission.links[0].from_socket if emission.is_linked else None
    for link in list(emission.links):
        tree.links.remove(link)
    result = mix.outputs["Result"]
    base_emission = float(copy.get("studio_base_emission", 0.0))
    if own is not None and base_emission > 0:
        # Self-lit surfaces (backlit onyx) keep their own glow on top of the baked light:
        # emission = base × lightmap + factor × own colour (factor set per preset in ``use``).
        glow = tree.nodes.new("ShaderNodeMix")
        glow.name = SELF_NODE
        glow.data_type = "RGBA"
        glow.blend_type = "ADD"
        tree.links.new(result, glow.inputs["A"])
        tree.links.new(own, glow.inputs["B"])
        result = glow.outputs["Result"]
        copy["studio_self_emission"] = base_emission
    tree.links.new(result, emission)
    bsdf.inputs["Emission Strength"].default_value = 1.0
    copy.pop("studio_base_emission", None)
    copy["studio_baked_layer"] = layer
    cache[key] = copy
    return copy


class BakedShading:
    """Swaps an environment's baked meshes to lightmap shading; ``use(preset)`` picks the map."""

    def __init__(self, repo_root: Path, env_id: str, scene: Any, log: Callable[[str], None]) -> None:
        self.work = repo_root / "assets" / ".work" / "bake" / env_id
        self.env_id = env_id
        self.images: dict[tuple[str, str], Any] = {}
        self.materials: dict[tuple[str, str], Any] = {}
        self.layers: set[str] = set()
        self.meshes = 0
        self.illuminants: dict[str, float] = {}
        self.ambients: dict[str, float] = {}
        self.diffusers: list[Any] = []
        self._glass(scene)
        for obj in scene.objects:
            layer = obj.get("lightmap")
            if obj.type != "MESH" or not layer:
                continue
            self.layers.add(str(layer))
            for index, material in enumerate(obj.data.materials):
                if material is None or material.name.startswith(EMITTERS):
                    continue
                obj.data.materials[index] = _baked_material(material, str(layer), self.materials)
            self.meshes += 1
        log(f"{env_id}: {self.meshes} meshes shaded with baked lighting ({len(self.layers)} layers)")

    def _glass(self, scene: Any) -> None:
        import bpy

        """EEVEE cannot see through thin transmissive panes without ray-traced refraction, so
        glazing gets a dithered, mostly transparent reflective variant and casts no shadow."""
        variants: dict[str, Any] = {}
        for obj in scene.objects:
            if obj.type != "MESH" or not obj.data.materials:
                continue
            slots = obj.data.materials
            if not all(m is not None and m.name.startswith(GLASS) for m in slots):
                continue
            for index, material in enumerate(slots):
                if material.name not in variants:
                    copy = material.copy()
                    copy.name = f"EEVEE_{material.name}"
                    bsdf = next((n for n in copy.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                    if bsdf is not None:
                        bsdf.inputs["Transmission Weight"].default_value = 0.0
                        bsdf.inputs["Alpha"].default_value = 0.12
                        bsdf.inputs["Roughness"].default_value = 0.02
                    if hasattr(copy, "surface_render_method"):
                        copy.surface_render_method = "DITHERED"
                    elif hasattr(copy, "blend_method"):
                        copy.blend_method = "HASHED"
                    variants[material.name] = copy
                slots[index] = variants[material.name]
            obj.visible_shadow = False
        # Opal shades and globes are not baked, and live world light is dimmed indoors: they
        # become opaque diffuse white and get the room's baked light level as ambient emission
        # (``use``), so they read as lit white by day and keep their own glow when switched on.
        for material in list(bpy.data.materials):
            if not material.name.startswith("MAT_diffuser__") or material.node_tree is None:
                continue
            bsdf = next((n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf is not None:
                bsdf.inputs["Transmission Weight"].default_value = 0.0
                if "Subsurface Weight" in bsdf.inputs:
                    bsdf.inputs["Subsurface Weight"].default_value = 0.3
                material["studio_glow_rgb"] = list(bsdf.inputs["Emission Color"].default_value)
                self.diffusers.append(material)

    def _image(self, layer: str, lightmap: str) -> Any:
        import bpy

        key = (layer, lightmap)
        if key not in self.images:
            path = self.work / f"{layer}-{lightmap}.dn.exr"
            if not path.exists():
                raise JobError(
                    f"{self.env_id}: no baked {lightmap} lightmap for layer '{layer}'; run the bake"
                )
            image = bpy.data.images.load(str(path), check_existing=True)
            image.colorspace_settings.name = "Linear Rec.709"
            self.images[key] = image
        return self.images[key]

    def illuminant(self, lightmap: str) -> float:
        """Colour temperature (K) of the baked light on the room's main surfaces for one lightmap
        (mid-tone texels, so the skylit interior and not the sunlit exterior sets it)."""
        import numpy as np

        from .colour import estimate_kelvin

        if lightmap not in self.illuminants:
            total = np.zeros(3, dtype=np.float64)
            for layer in sorted(self.layers):
                if layer not in ILLUMINANT_LAYERS:
                    continue
                image = self._image(layer, lightmap)
                w, h = image.size
                pixels = np.empty(w * h * 4, dtype=np.float32)
                image.pixels.foreach_get(pixels)
                rgb = pixels.reshape(-1, 4)[::7, :3]
                luminance = rgb.mean(axis=1)
                lit = luminance[luminance > 0]
                if not lit.size:
                    continue
                # Interior mid-tones: skip unlit texels and the brightest 15 % (direct sun and
                # sunlit exterior), which would pull the estimate towards the sun's colour.
                low, high = np.percentile(lit, [5, 85])
                mask = (luminance >= low) & (luminance <= high)
                total += rgb[mask].sum(axis=0)
            self.illuminants[lightmap] = estimate_kelvin((float(total[0]), float(total[1]), float(total[2])))
        return self.illuminants[lightmap]

    def prepare_view(self, scene: Any, preset_id: str) -> dict[str, float]:
        """After ``lighting.apply_preset``: dims world lighting on surfaces and sets the white point."""
        # The night HDRI is low-resolution and noisy at night exposures: keep it dim through glass.
        self._dim_world(scene, camera=0.3 if preset_id == "night" else 1.0)
        return self.white_balance(scene, preset_id)

    @staticmethod
    def _dim_world(scene: Any, camera: float = 1.0) -> None:
        tree = scene.world.node_tree if scene.world is not None else None
        if tree is None or "studio_world_dim" in tree.nodes:
            return
        full = tree.nodes.get("studio_background")
        output = next((n for n in tree.nodes if n.type == "OUTPUT_WORLD"), None)
        if full is None or output is None:
            return
        dim = tree.nodes.new("ShaderNodeBackground")
        dim.name = "studio_world_dim"
        colour = full.inputs["Color"]
        if colour.is_linked:
            tree.links.new(colour.links[0].from_socket, dim.inputs["Color"])
        else:
            dim.inputs["Color"].default_value = colour.default_value[:]
        dim.inputs["Strength"].default_value = full.inputs["Strength"].default_value * WORLD_LIGHT
        path = tree.nodes.new("ShaderNodeLightPath")
        mix = tree.nodes.new("ShaderNodeMixShader")
        tree.links.new(path.outputs["Is Camera Ray"], mix.inputs[0])
        tree.links.new(dim.outputs["Background"], mix.inputs[1])
        tree.links.new(full.outputs["Background"], mix.inputs[2])
        tree.links.new(mix.outputs["Shader"], output.inputs["Surface"])
        full.inputs["Strength"].default_value *= camera

    @staticmethod
    def correct_cast(scene: Any, preview: Path, preset_id: str) -> dict[str, float]:
        """Camera-style auto white balance on what the camera actually sees.

        Grey-world on the preview's mid-tones (windows and deep shadow excluded): the residual
        cast moves the view white point by ``CAST_AMOUNT`` of the way (mired), on top of the
        lightmap-based white point. Daylit interiors lose the sky-blue cast; night keeps most of
        its warmth."""
        import bpy
        import numpy as np

        from .colour import estimate_kelvin, white_point

        view = scene.view_settings
        if not hasattr(view, "use_white_balance"):
            return {}
        image = bpy.data.images.load(str(preview), check_existing=False)
        image.colorspace_settings.name = "Non-Color"
        pixels = np.empty(image.size[0] * image.size[1] * 4, dtype=np.float32)
        image.pixels.foreach_get(pixels)
        bpy.data.images.remove(image)
        rgb = np.clip(pixels.reshape(-1, 4)[:, :3], 0.0, 1.0) ** 2.2
        luminance = rgb.mean(axis=1)
        low, high = np.percentile(luminance, [10, 85])
        mid = rgb[(luminance >= low) & (luminance <= high)]
        if not mid.size:
            return {}
        mean = mid.mean(axis=0)
        cast = estimate_kelvin((float(mean[0]), float(mean[1]), float(mean[2])))
        lightmap, _ = preset_lightmap(preset_id)
        current = view.white_balance_temperature if view.use_white_balance else 6500.0
        # Shift the white point by part of the residual cast, in mired.
        shift = 1e6 / white_point(cast, CAST_AMOUNT[lightmap]) - 1e6 / 6500.0
        kelvin = max(1800.0, min(15000.0, 1e6 / (1e6 / current + shift)))
        view.use_white_balance = True
        view.white_balance_temperature = kelvin
        view.white_balance_tint = 0.0
        return {"cameraCastK": round(cast), "whitePointK": round(kelvin)}

    def ambient(self, lightmap: str) -> float:
        """Median baked light (linear) on the walls and ceiling: the room's general light level."""
        import numpy as np

        if lightmap not in self.ambients:
            values = []
            for layer in ("walls", "ceiling"):
                if layer not in self.layers:
                    continue
                image = self._image(layer, lightmap)
                w, h = image.size
                pixels = np.empty(w * h * 4, dtype=np.float32)
                image.pixels.foreach_get(pixels)
                luminance = pixels.reshape(-1, 4)[::7, :3].mean(axis=1)
                values.append(luminance[luminance > 0])
            joined = np.concatenate(values) if values else np.zeros(1)
            self.ambients[lightmap] = float(np.median(joined)) if joined.size else 0.0
        return self.ambients[lightmap]

    def white_balance(self, scene: Any, preset_id: str) -> dict[str, float]:
        """Sets the view white point from the baked illuminant of the preset's lightmap."""
        from .colour import white_point

        lightmap, _ = preset_lightmap(preset_id)
        measured = self.illuminant(lightmap)
        kelvin = white_point(measured, WHITE_BALANCE_AMOUNT[lightmap])
        view = scene.view_settings
        if hasattr(view, "use_white_balance"):
            view.use_white_balance = True
            view.white_balance_temperature = kelvin
            view.white_balance_tint = 0.0
        return {"illuminantK": round(measured), "whitePointK": round(kelvin)}

    def use(self, preset_id: str) -> dict[str, Any]:
        """Points every baked material at the preset's lightmap and strength."""
        from .presets import get_preset

        lightmap, strength = preset_lightmap(preset_id)
        emissive = get_preset(preset_id).emissive
        for material in self.materials.values():
            layer = material.get("studio_baked_layer")
            if layer is None:
                continue
            tree = material.node_tree
            tree.nodes[IMAGE_NODE].image = self._image(str(layer), lightmap)
            bsdf = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
            bsdf.inputs["Emission Strength"].default_value = strength
            own = material.get("studio_self_emission")
            if own is not None:
                factor = float(own) * emissive / max(strength, 1e-6)
                tree.nodes[SELF_NODE].inputs["Factor"].default_value = factor
        ambient = 0.8 * self.ambient(lightmap) * strength
        for material in self.diffusers:
            bsdf = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            own = float(material.get("studio_base_emission", 0.0)) * emissive
            if not bsdf.inputs["Emission Color"].is_linked:
                # Lit: the lamp's warm glow colour; off: the opal's own colour under room light.
                glow = list(material["studio_glow_rgb"]) if own > ambient else None
                bsdf.inputs["Emission Color"].default_value = (
                    glow or bsdf.inputs["Base Color"].default_value[:]
                )
            bsdf.inputs["Emission Strength"].default_value = own + ambient
        return {"lightmap": lightmap, "strength": strength, "ambient": round(ambient, 4)}


def require_gpu(log: Callable[[str], None]) -> dict[str, str]:
    """EEVEE must run on the GPU: refuse a software OpenGL/Vulkan fallback (llvmpipe and the like).

    Call after one EEVEE render, which creates the GPU context in background mode."""
    try:
        import gpu

        info = {
            "backend": str(gpu.platform.backend_type_get()),
            "vendor": gpu.platform.vendor_get(),
            "renderer": gpu.platform.renderer_get(),
            "device": str(gpu.platform.device_type_get()),
        }
    except Exception as error:  # noqa: BLE001 — report rather than guess
        raise JobError(f"cannot query the GPU used by EEVEE: {error}") from error
    text = f"{info['vendor']} {info['renderer']} {info['device']}".lower()
    if any(word in text for word in ("llvmpipe", "softpipe", "software", "basic render", "swiftshader")):
        raise JobError(f"EEVEE fell back to software rendering ({info['renderer']}); stopping")
    log(f"GPU: {info['renderer']} ({info['backend']})")
    return info


def configure_eevee(scene: Any, samples: int, raytracing: bool = True) -> None:
    scene.render.engine = "BLENDER_EEVEE"
    eevee = scene.eevee
    eevee.taa_render_samples = samples
    if raytracing and hasattr(eevee, "use_raytracing"):
        eevee.use_raytracing = True
        if hasattr(eevee, "ray_tracing_method"):
            eevee.ray_tracing_method = "SCREEN"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "None"
