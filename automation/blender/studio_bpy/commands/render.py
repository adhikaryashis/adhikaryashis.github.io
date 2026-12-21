"""render: posters per lighting preset plus thumbnails.

Default engine ``cycles``: path-traced posters at 2560 × 1440 (no bake needed); ``device`` picks
cpu, gpu or both. ``engine: "eevee"`` renders on the GPU with the baked lightmaps
(``baked_shading``, each preset's own map and strength: morning/afternoon/golden-hour → day,
evening/night → night) and screen space ray-traced reflections. Output: assets/renders/<id>/<version>/<preset>.jpg and
<preset>-thumb.jpg. Never saves studio.blend. Cycles is enabled explicitly (--factory-startup).
"""

from __future__ import annotations

import json
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

from ..devices import use_device
from ..job import Job, JobError
from ..naming import camera_name, scoped
from ..presets import PRESET_IDS, exposure_with_highlights, get_preset
from ..stamps import disable_stamps
from .common import blend_path, env_ids, load_env, require_scene

DEFAULTS = {
    "engine": "cycles",
    "device": "cpu",
    "samples": 128,
    "previewSamples": 12,
    "resolution": [2560, 1440],
    "thumbnail": [480, 270],
}
ENGINES = ("eevee", "cycles")


def _output(scene: Any, resolution: list[int]) -> None:
    scene.render.resolution_x, scene.render.resolution_y = resolution
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 90
    scene.render.image_settings.color_mode = "RGB"
    disable_stamps(scene.render)
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "None"


def _configure_engine(scene: Any, engine: str, samples: int, resolution: list[int], device: str) -> None:
    if engine == "eevee":
        from ..baked_shading import configure_eevee

        configure_eevee(scene, samples)
        _output(scene, resolution)
    else:
        _configure(scene, samples, resolution, device)


def _configure(scene: Any, samples: int, resolution: list[int], device: str) -> None:
    scene.render.engine = "CYCLES"
    cycles = scene.cycles
    cycles.device = "CPU" if device == "cpu" else "GPU"
    cycles.samples = samples
    cycles.use_adaptive_sampling = True
    cycles.adaptive_threshold = 0.02
    cycles.use_denoising = True
    cycles.denoiser = "OPENIMAGEDENOISE"
    cycles.denoising_use_gpu = False  # keeps video memory for the path tracer
    cycles.use_auto_tile = True
    cycles.tile_size = 1024
    cycles.max_bounces = 8
    cycles.diffuse_bounces = 3
    cycles.glossy_bounces = 3
    cycles.transmission_bounces = 6
    cycles.transparent_max_bounces = 8
    cycles.caustics_reflective = False
    cycles.caustics_refractive = False
    cycles.blur_glossy = 1.0
    cycles.sample_clamp_indirect = 8.0
    scene.render.threads_mode = "AUTO"
    _output(scene, resolution)


def _hide_glass_from_light(scene: Any) -> None:
    """Window glass stays visible to the camera but does not block sun/sky light (no caustics needed)."""
    for obj in scene.objects:
        if (
            obj.type == "MESH"
            and obj.data.materials
            and all(m is not None and m.name == "MAT_glass__clear" for m in obj.data.materials)
        ):
            obj.visible_shadow = False
            obj.visible_diffuse = False


def display_luminance(path: Path) -> tuple[float, float]:
    """(median, 95th percentile) display-referred luminance of a rendered preview."""
    import bpy
    import numpy as np

    image = bpy.data.images.load(str(path), check_existing=False)
    image.colorspace_settings.name = "Non-Color"
    pixels = np.empty(image.size[0] * image.size[1] * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    luminance = pixels.reshape(-1, 4)[:, :3] @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    return float(np.median(luminance)), float(np.percentile(luminance, 95))


def _thumbnail(source: Path, target: Path, size: list[int]) -> None:
    import bpy

    image = bpy.data.images.load(str(source), check_existing=False)
    image.scale(size[0], size[1])
    image.file_format = "JPEG"
    image.save(filepath=str(target), quality=85)
    bpy.data.images.remove(image)


def run(job: Job, log: Callable[[str], None]) -> dict[str, Any]:
    import bpy

    from .. import lighting, project

    params = {**DEFAULTS, **job.params}
    if not project.open_project(blend_path(job)):
        raise FileNotFoundError("assets/blender/studio.blend does not exist; run asset:build first")
    engine = str(params["engine"])
    if engine not in ENGINES:
        raise JobError(f"Unknown render engine '{engine}' (use {' or '.join(ENGINES)})")
    device = str(params["device"])
    if engine == "cycles":
        compute = use_device(device)
        log(f"device: {compute['device']} {compute['backend'] or ''} {', '.join(compute['names'])}")
    results: dict[str, Any] = {}
    gpu: dict[str, str] | None = None
    for env_id in env_ids(job):
        env = load_env(job, env_id)
        scene = require_scene(env_id)
        requested = params.get("presets", "all")
        presets = list(env["lighting"]["presets"]) if requested == "all" else list(requested)
        for preset_id in presets:
            if preset_id not in PRESET_IDS:
                raise JobError(f"Unknown preset '{preset_id}'")
        view = params.get("camera") or env["defaultViewpoint"]
        camera = bpy.data.objects.get(scoped(camera_name(view), env_id))
        if camera is None:
            raise JobError(f"{env_id}: no camera for viewpoint '{view}'")
        scene.camera = camera
        _hide_glass_from_light(scene)
        shading = None
        if engine == "eevee":
            from ..baked_shading import BakedShading

            if not scene.get("lightmaps"):
                raise JobError(f"{env_id}: not baked; run the bake first or render with engine 'cycles'")
            shading = BakedShading(job.repo_root, env_id, scene, log)
        windows = json.loads(scene.get("studio_windows", "[]"))
        out_dir = job.repo_path(f"assets/renders/{env_id}/{env['version']}")
        out_dir.mkdir(parents=True, exist_ok=True)
        posters = []
        for preset_id in presets:
            preset = get_preset(preset_id)
            info = lighting.apply_preset(
                scene, env_id, preset, job.repo_root, float(scene.get("studio_glazing_bearing", 0.0)), windows
            )
            if engine == "cycles" and preset.visible_sky < 1.0:
                lighting.dim_visible_sky(scene.world, preset.visible_sky)
            if shading is not None:
                info = {
                    **info,
                    "baked": shading.use(preset_id),
                    "white": shading.prepare_view(scene, preset_id),
                }
            exposure = float(params.get("exposure", 0.0))
            if params.get("autoExposure", True):
                _configure_engine(
                    scene,
                    engine,
                    int(params["previewSamples"]),
                    [params["resolution"][0] // 5, params["resolution"][1] // 5],
                    device,
                )
                scene.view_settings.exposure = exposure
                preview = job.output_dir / f"preview-{env_id}-{preset_id}.jpg"
                scene.render.filepath = str(preview)
                bpy.ops.render.render(write_still=True, scene=scene.name)
                if engine == "eevee" and gpu is None:
                    from ..baked_shading import require_gpu

                    gpu = require_gpu(log)
                if shading is not None:
                    info["white"] = {**info["white"], **shading.correct_cast(scene, preview, preset_id)}
                median, high = display_luminance(preview)
                # Daylit interiors sit far below the sunlit exterior: allow up to ±6 stops.
                correction = exposure_with_highlights(median, high, preset.target_median, limit=6.0)
                exposure = max(-6.0, min(6.0, exposure + correction))
                log(
                    f"{env_id}/{preset_id}: preview median {median:.3f} p95 {high:.3f}"
                    f" -> exposure {exposure:+.2f}"
                )
            _configure_engine(scene, engine, int(params["samples"]), list(params["resolution"]), device)
            scene.view_settings.exposure = exposure
            poster = out_dir / f"{preset_id}.jpg"
            scene.render.filepath = str(poster)
            started = time.time()
            bpy.ops.render.render(write_still=True, scene=scene.name)
            seconds = round(time.time() - started, 1)
            thumb = out_dir / f"{preset_id}-thumb.jpg"
            _thumbnail(poster, thumb, list(params["thumbnail"]))
            log(f"{env_id}/{preset_id}: rendered in {seconds}s")
            posters.append(
                {
                    "presetId": preset_id,
                    "file": poster.relative_to(job.repo_root).as_posix(),
                    "thumbnail": thumb.relative_to(job.repo_root).as_posix(),
                    "exposure": round(exposure, 3),
                    "seconds": seconds,
                    "camera": camera_name(view),
                    "samples": int(params["samples"]),
                    "engine": engine,
                    "lighting": info,
                }
            )
        results[env_id] = {"posters": posters, "engine": engine, "gpu": gpu}
    return results
