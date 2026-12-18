"""Scene validation rules (pure Python) over an inspection snapshot.

``inspect_scene`` (bpy) produces the snapshot; these rules turn it into issues
with the same shape as the Node QualityReport issues: {severity, code, message, subject}.
"""

from __future__ import annotations

from typing import Any

from .layout import scale_matches
from .naming import LAYER_IDS, camera_name, classify, door_name, hotspot_name, is_conventional, parse_material
from .spec import FIXED_SLOTS, SOURCED_SLOTS

Issue = dict[str, str]


def issue(severity: str, code: str, message: str, subject: str | None = None) -> Issue:
    data = {"severity": severity, "code": code, "message": message}
    if subject:
        data["subject"] = subject
    return data


def validate_snapshot(
    snapshot: dict[str, Any], env: dict[str, Any], max_triangles: int | None = None
) -> list[Issue]:
    issues: list[Issue] = []
    env_id = env["id"]
    expected_scene = f"SCN_{env_id}"
    if snapshot.get("scene") != expected_scene:
        issues.append(
            issue("error", "SCENE_NAME", f"Scene must be named {expected_scene}", snapshot.get("scene"))
        )

    if abs(float(snapshot.get("unitScale", 1.0)) - 1.0) > 1e-6 or snapshot.get(
        "lengthUnit", "METERS"
    ) not in (
        "METERS",
        "ADAPTIVE",
    ):
        issues.append(issue("error", "UNIT_SCALE", "Scene units must be metric metres at scale 1"))

    names = [o["name"] for o in snapshot.get("objects", [])]
    for name in names + list(snapshot.get("layers", [])):
        if not is_conventional(name):
            issues.append(
                issue("error", "NAME_CONVENTION", f"'{name}' does not match its prefix convention", name)
            )
    duplicates = sorted({n for n in names if names.count(n) > 1})
    for name in duplicates:
        issues.append(issue("error", "DUPLICATE_NAME", f"Node name '{name}' is used more than once", name))

    cameras = set(snapshot.get("cameras", []))
    for viewpoint in env.get("viewpoints", []):
        expected = camera_name(viewpoint["id"])
        if expected not in cameras:
            issues.append(
                issue("error", "CAMERA_MISSING", f"Viewpoint camera {expected} is missing", expected)
            )
    if not cameras:
        issues.append(issue("error", "NO_CAMERA", "The scene has no CAM_ cameras"))

    hotspots = set(snapshot.get("hotspots", []))
    for hotspot in env.get("hotspots", []):
        expected = hotspot_name(hotspot["id"])
        if expected not in hotspots:
            issues.append(
                issue("error", "HOTSPOT_MISSING", f"Hotspot anchor {expected} is missing", expected)
            )

    doors = set(snapshot.get("doors", []))
    for connection in env.get("connections", []):
        expected = door_name(connection["target"])
        if expected not in doors:
            issues.append(issue("error", "DOOR_MISSING", f"Doorway {expected} is missing", expected))

    layers = set(snapshot.get("layers", []))
    for layer in env.get("layers", []):
        if f"LYR_{layer['id']}" not in layers:
            issues.append(
                issue("warning", "LAYER_EMPTY", f"Declared layer LYR_{layer['id']} has no node", layer["id"])
            )
    declared = {f"LYR_{layer['id']}" for layer in env.get("layers", [])}
    for layer in sorted(layers - declared):
        if layer.removeprefix("LYR_") in LAYER_IDS:
            issues.append(
                issue("warning", "LAYER_UNDECLARED", f"{layer} is not declared in environment.json", layer)
            )

    slots = {slot["id"] for slot in env.get("materialSlots", [])} | set(FIXED_SLOTS) | SOURCED_SLOTS
    for material in snapshot.get("materials", []):
        parsed = parse_material(material)
        if parsed is None:
            issues.append(
                issue(
                    "error",
                    "MATERIAL_NAME",
                    f"Material '{material}' must be named MAT_<slot>__<variant>",
                    material,
                )
            )
        elif parsed[0] not in slots:
            issues.append(
                issue("warning", "MATERIAL_SLOT_UNKNOWN", f"Slot '{parsed[0]}' is not declared", material)
            )

    for image in snapshot.get("images", []):
        name = image.get("name", "?")
        if image.get("packed"):
            issues.append(issue("error", "IMAGE_PACKED", "Textures must stay external (not packed)", name))
        if not image.get("exists", True):
            issues.append(
                issue("error", "IMAGE_MISSING", f"Texture file not found: {image.get('path')}", name)
            )
        path = str(image.get("path", ""))
        if path and not path.startswith("//"):
            issues.append(
                issue(
                    "error",
                    "IMAGE_ABSOLUTE_PATH",
                    "Texture paths must be relative to the .blend (//...)",
                    name,
                )
            )

    for obj in snapshot.get("objects", []):
        if obj.get("type") == "MESH" and obj.get("triangles", 0) == 0:
            issues.append(issue("warning", "EMPTY_MESH", "Mesh object has no faces", obj["name"]))
        if obj.get("type") == "MESH" and not obj.get("materials"):
            issues.append(issue("error", "NO_MATERIAL", "Mesh object has no material", obj["name"]))
        scale = obj.get("scale")
        if scale and any(abs(abs(s) - 1.0) > 1e-4 for s in scale):
            issues.append(
                issue("warning", "OBJECT_SCALE", "Object scale is not applied (expected 1,1,1)", obj["name"])
            )
        if obj.get("type") == "LIGHT" and classify(obj["name"]) != "light":
            issues.append(
                issue("error", "LIGHT_NAME", "Exported lights must be named LGT_<group>_<name>", obj["name"])
            )
        if obj.get("type") == "CAMERA" and classify(obj["name"]) != "camera":
            issues.append(issue("error", "CAMERA_NAME", "Cameras must be named CAM_<id>", obj["name"]))

    walls = snapshot.get("layerBounds", {}).get("LYR_walls")
    if walls:
        size = tuple(walls["max"][i] - walls["min"][i] for i in range(3))
        if not scale_matches(env["dimensions"], size):
            issues.append(
                issue(
                    "error",
                    "SCALE_MISMATCH",
                    f"Walls measure {size[0]:.2f}×{size[1]:.2f}×{size[2]:.2f} m; "
                    f"declared {env['dimensions']}",
                )
            )

    triangles = int(snapshot.get("triangles", 0))
    if max_triangles is not None and triangles > max_triangles:
        issues.append(
            issue(
                "warning",
                "TRIANGLES_HIGH",
                f"{triangles} triangles exceed the high-tier budget {max_triangles}",
            )
        )
    return issues


def status_of(issues: list[Issue]) -> str:
    if any(i["severity"] == "error" for i in issues):
        return "failed"
    if any(i["severity"] == "warning" for i in issues):
        return "passed-with-warnings"
    return "passed"
