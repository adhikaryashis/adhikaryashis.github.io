"""flythrough: a seamless 60 fps EEVEE (GPU) camera loop through each room, lit by the baked lightmaps.

The camera follows ``lightmap.camera_loop`` through the environment's viewpoints: a smoothed
closed spline at constant speed with eased heading changes; frame N would equal frame 0, so the
video loops without a seam or a repeated frame. Baked meshes use the shared lightmap shading
(``baked_shading``, the preset's map and strength); foliage, glass and lamps keep live shading.
EEVEE must run on the GPU (a software fallback stops the job). Frames go to
assets/.work/flythrough/<id>/ and are reused only when fps, size, samples, exposure and path match
(otherwise they are discarded). Blender's built-in FFmpeg encodes WebM (VP9) and MP4 (H.264) at
720p and 480p, GOP 2 s, into assets/renders/<id>/<version>/flythrough-<height>.{webm,mp4}.
Never saves studio.blend.
"""

from __future__ import annotations

import hashlib
import json
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

from ..baked_shading import BakedShading, configure_eevee, require_gpu
from ..frames import drop_black_frames
from ..geometry import gltf_to_blender
from ..job import Job, JobError
from ..lightmap import camera_loop
from ..presets import exposure_with_highlights, get_preset
from ..stamps import disable_stamps
from .common import blend_path, env_ids, load_env, require_scene

DEFAULTS: dict[str, Any] = {
    "seconds": 9,
    "fps": 60,
    "samples": 16,
    #: Also try this many samples on frame 0; used when it matches ``samples`` within tolerance.
    "trySamples": 8,
    "sizes": [[1280, 720], [854, 480]],
    #: kbit/s per output height and container (720p WebM ≈ 5 MB for 9 s).
    "bitrates": {"720": {"webm": 4400, "mp4": 5000}, "480": {"webm": 2000, "mp4": 2300}},
    "preset": "afternoon",
}
#: Mean / 99th-percentile display difference allowed between trySamples and samples.
TRY_TOLERANCE = (0.004, 0.04)


def _camera_path(env: dict[str, Any], frames: int) -> list[tuple[Any, Any]]:
    from mathutils import Vector

    views = [
        (gltf_to_blender(tuple(v["position"])), gltf_to_blender(tuple(v["target"])))
        for v in env["viewpoints"]
    ]
    return [(Vector(p), Vector(d)) for p, d in camera_loop(views, frames)]


def _render_still(scene: Any, path: Path, size: tuple[int, int]) -> None:
    import bpy

    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True, scene=scene.name)


def _difference(a: Path, b: Path) -> tuple[float, float]:
    import bpy
    import numpy as np

    arrays = []
    for path in (a, b):
        image = bpy.data.images.load(str(path), check_existing=False)
        image.colorspace_settings.name = "Non-Color"
        pixels = np.empty(image.size[0] * image.size[1] * 4, dtype=np.float32)
        image.pixels.foreach_get(pixels)
        bpy.data.images.remove(image)
        arrays.append(pixels.reshape(-1, 4)[:, :3])
    diff = np.abs(arrays[0] - arrays[1]).max(axis=1)
    return float(diff.mean()), float(np.percentile(diff, 99))


def _prepare_frames(frames_dir: Path, signature: dict[str, Any], log: Callable[[str], None]) -> None:
    """Keeps existing frames only if they were rendered with the same settings; else discards them."""
    frames_dir.mkdir(parents=True, exist_ok=True)
    meta = frames_dir / "frames.json"
    previous = json.loads(meta.read_text("utf-8")) if meta.exists() else None
    stale = sorted(frames_dir.glob("f_*.png"))
    if previous != signature and stale:
        for frame in stale:
            frame.unlink()
        log(f"discarded {len(stale)} frames rendered with other settings")
    meta.write_text(json.dumps(signature, indent=2), "utf-8")


def _encode(
    scene_name: str,
    frames_dir: Path,
    count: int,
    fps: int,
    source_size: list[int],
    size: list[int],
    out: Path,
    container: str,
    kbps: int,
) -> None:
    import bpy

    enc = bpy.data.scenes.new(f"__encode_{scene_name}")
    try:
        enc.view_settings.view_transform = "Standard"
        enc.view_settings.look = "None"
        enc.render.resolution_x, enc.render.resolution_y = size
        enc.render.resolution_percentage = 100
        disable_stamps(enc.render)
        editor = enc.sequence_editor_create()
        files = [f"f_{i:04d}.png" for i in range(count)]
        try:
            strip = editor.strips.new_image("frames", str(frames_dir / files[0]), 1, 1, fit_method="ORIGINAL")
        except TypeError:
            strip = editor.strips.new_image("frames", str(frames_dir / files[0]), 1, 1)
        for name in files[1:]:
            strip.elements.append(name)
        # Scale the 720p frames to the output explicitly (fit methods differ between versions).
        strip.transform.scale_x = size[0] / source_size[0]
        strip.transform.scale_y = size[1] / source_size[1]
        enc.frame_start, enc.frame_end = 1, count
        enc.render.fps = fps
        enc.render.fps_base = 1.0
        enc.render.use_sequencer = True
        settings = enc.render.image_settings
        settings.media_type = "VIDEO"
        settings.file_format = "FFMPEG"
        ffmpeg = enc.render.ffmpeg
        if container == "webm":
            ffmpeg.format, ffmpeg.codec = "WEBM", "WEBM"
        else:
            ffmpeg.format, ffmpeg.codec = "MPEG4", "H264"
        ffmpeg.constant_rate_factor = "NONE"
        ffmpeg.video_bitrate = kbps
        ffmpeg.maxrate = int(kbps * 1.6)
        ffmpeg.buffersize = kbps * 2
        ffmpeg.gopsize = fps * 2
        ffmpeg.ffmpeg_preset = "GOOD"
        ffmpeg.audio_codec = "NONE"
        enc.render.filepath = str(out)
        enc.render.use_file_extension = False
        bpy.ops.render.render(animation=True, scene=enc.name)
    finally:
        bpy.data.scenes.remove(enc)


def run(job: Job, log: Callable[[str], None]) -> dict[str, Any]:
    import bpy

    from .. import lighting, project
    from .render import display_luminance

    params = {**DEFAULTS, **job.params}
    if not project.open_project(blend_path(job)):
        raise FileNotFoundError("assets/blender/studio.blend does not exist; run asset:build first")
    results: dict[str, Any] = {}
    gpu: dict[str, str] | None = None
    for env_id in env_ids(job):
        env = load_env(job, env_id)
        scene = require_scene(env_id)
        if not scene.get("lightmaps"):
            raise JobError(f"{env_id}: not baked; run the bake first")
        preset_id = str(params["preset"])
        preset = get_preset(preset_id)
        lighting.apply_preset(
            scene,
            env_id,
            preset,
            job.repo_root,
            float(scene.get("studio_glazing_bearing", 0.0)),
            json.loads(scene.get("studio_windows", "[]")),
        )
        shading = BakedShading(job.repo_root, env_id, scene, log)
        baked = {**shading.use(preset_id), **shading.prepare_view(scene, preset_id)}
        samples = int(params["samples"])
        configure_eevee(scene, samples)
        fps = int(params["fps"])
        count = int(round(float(params["seconds"]) * fps))
        view = next(v for v in env["viewpoints"] if v["id"] == env["defaultViewpoint"])
        data = bpy.data.cameras.new(f"FLY_cam~{env_id}")
        data.lens = float(view.get("focalLengthMm", 26))
        data.sensor_fit = "VERTICAL"
        data.sensor_height = 24.0
        data.clip_start = 0.05
        data.clip_end = 200.0
        camera = bpy.data.objects.new(f"FLY_cam~{env_id}", data)
        scene.collection.objects.link(camera)
        camera.rotation_mode = "QUATERNION"
        path = _camera_path(env, count)
        previous = None
        digest = hashlib.sha1()
        for frame, (position, direction) in enumerate(path):
            quat = direction.to_track_quat("-Z", "Y")
            if previous is not None and quat.dot(previous) < 0:
                quat.negate()  # keep the quaternion track continuous
            previous = quat
            camera.location = position
            camera.rotation_quaternion = quat
            camera.keyframe_insert("location", frame=frame)
            camera.keyframe_insert("rotation_quaternion", frame=frame)
            digest.update(f"{position.x:.4f},{position.y:.4f},{position.z:.4f},{quat.w:.4f}".encode())
        scene.camera = camera
        scene.frame_set(0)
        width, height = params["sizes"][0]
        # Exposure from a small preview of frame 0 (also creates the GPU context for the check).
        scene.view_settings.exposure = 0.0
        preview = job.output_dir / f"preview-{env_id}.png"
        _render_still(scene, preview, (width // 4, height // 4))
        if gpu is None:
            gpu = require_gpu(log)
        baked = {**baked, **shading.correct_cast(scene, preview, preset_id)}
        median, high = display_luminance(preview)
        exposure = max(
            -6.0, min(6.0, exposure_with_highlights(median, high, preset.target_median, limit=6.0))
        )
        exposure = float(params.get("exposure", exposure))
        scene.view_settings.exposure = exposure
        # Fewer samples when frame 0 is indistinguishable at full size.
        try_samples = int(params.get("trySamples") or 0)
        if 0 < try_samples < samples:
            full = job.output_dir / f"try-{env_id}-{samples}.png"
            low = job.output_dir / f"try-{env_id}-{try_samples}.png"
            _render_still(scene, full, (width, height))
            scene.eevee.taa_render_samples = try_samples
            _render_still(scene, low, (width, height))
            mean, p99 = _difference(full, low)
            if mean <= TRY_TOLERANCE[0] and p99 <= TRY_TOLERANCE[1]:
                samples = try_samples
            scene.eevee.taa_render_samples = samples
            log(
                f"{env_id}: {try_samples} vs {int(params['samples'])} samples differ {mean:.4f} / p99 {p99:.4f}"
            )
        frames_dir = job.repo_root / "assets" / ".work" / "flythrough" / env_id
        signature = {
            "fps": fps,
            "frames": count,
            "size": [width, height],
            "samples": samples,
            "exposure": round(exposure, 3),
            "preset": preset_id,
            "path": digest.hexdigest()[:16],
        }
        _prepare_frames(frames_dir, signature, log)

        def brightness(path: Path) -> float:
            return display_luminance(path)[1]

        if dropped := drop_black_frames(frames_dir, brightness):
            log(f"{env_id}: discarded {dropped} black frames from an earlier run")
        scene.render.resolution_x, scene.render.resolution_y = width, height
        scene.frame_start, scene.frame_end = 0, count - 1
        scene.render.fps = fps
        scene.render.fps_base = 1.0
        scene.render.filepath = str(frames_dir / "f_####")
        scene.render.use_overwrite = False
        scene.render.use_placeholder = False
        started = time.time()
        bpy.ops.render.render(animation=True, scene=scene.name)
        if dropped := drop_black_frames(frames_dir, brightness):
            raise JobError(f"{env_id}: {dropped} frames came out black (GPU); run again to resume")
        render_seconds = round(time.time() - started, 1)
        log(f"{env_id}: {count} frames at {samples} samples in {render_seconds}s (exposure {exposure:+.2f})")
        out_dir = job.repo_path(f"assets/renders/{env_id}/{env['version']}")
        out_dir.mkdir(parents=True, exist_ok=True)
        videos = []
        for size in params["sizes"]:
            label = str(size[1])
            for container in ("webm", "mp4"):
                out = out_dir / f"flythrough-{label}.{container}"
                kbps = int(params["bitrates"][label][container])
                started = time.time()
                _encode(env_id, frames_dir, count, fps, [width, height], size, out, container, kbps)
                if not out.exists():
                    raise JobError(f"{env_id}: FFmpeg produced no {out.name}")
                videos.append(
                    {
                        "file": out.relative_to(job.repo_root).as_posix(),
                        "bytes": out.stat().st_size,
                        "seconds": round(time.time() - started, 1),
                    }
                )
                log(f"{env_id}: {out.name} {out.stat().st_size / 1e6:.2f} MB")
        results[env_id] = {
            "frames": count,
            "fps": fps,
            "durationSeconds": count / fps,
            "samples": samples,
            "bakedMeshes": shading.meshes,
            "lightmap": baked,
            "renderSeconds": render_seconds,
            "loop": "smoothed closed spline, constant speed, eased heading",
            "videos": videos,
            "exposure": round(exposure, 3),
            "gpu": gpu,
        }
    return results
