"""Blender → glTF naming conventions (mirror of packages/asset-schema/src/naming.ts).

Pure Python — used by the scene builder, the bpy validator and pytest.
"""

from __future__ import annotations

import re

LAYER_IDS = ("structure", "walls", "floor", "ceiling", "lighting", "furniture", "decor")

PREFIX = {
    "scene": "SCN_",
    "layer": "LYR_",
    "material": "MAT_",
    "camera": "CAM_",
    "light": "LGT_",
    "hotspot": "HOT_",
    "door": "DOOR_",
}

KEBAB = r"[a-z0-9]+(?:-[a-z0-9]+)*"

PATTERNS = {
    "scene": re.compile(rf"^SCN_({KEBAB})$"),
    "layer": re.compile(rf"^LYR_({'|'.join(LAYER_IDS)})$"),
    "material": re.compile(rf"^MAT_({KEBAB})__({KEBAB})$"),
    "camera": re.compile(rf"^CAM_({KEBAB})$"),
    "light": re.compile(rf"^LGT_({KEBAB})_({KEBAB})$"),
    "hotspot": re.compile(rf"^HOT_({KEBAB})$"),
    "door": re.compile(rf"^DOOR_({KEBAB})$"),
}
LOD_PATTERN = re.compile(r"^(.*)_LOD([0-2])$")
KEBAB_PATTERN = re.compile(rf"^{KEBAB}$")


def is_kebab(value: str) -> bool:
    return bool(KEBAB_PATTERN.match(value))


def classify(name: str) -> str | None:
    for kind, prefix in PREFIX.items():
        if name.startswith(prefix):
            return kind
    return None


def is_conventional(name: str) -> bool:
    """Prefixed names must match their pattern; unprefixed names are allowed."""
    kind = classify(name)
    return True if kind is None else bool(PATTERNS[kind].match(name))


def _require_kebab(*values: str) -> None:
    for value in values:
        if not is_kebab(value):
            raise ValueError(f"'{value}' is not a kebab-case identifier")


def scene_name(env_id: str) -> str:
    _require_kebab(env_id)
    return f"SCN_{env_id}"


def layer_name(layer: str) -> str:
    if layer not in LAYER_IDS:
        raise ValueError(f"Unknown layer '{layer}' (expected one of {', '.join(LAYER_IDS)})")
    return f"LYR_{layer}"


def material_name(slot: str, variant: str) -> str:
    _require_kebab(slot, variant)
    return f"MAT_{slot}__{variant}"


def camera_name(view_id: str) -> str:
    _require_kebab(view_id)
    return f"CAM_{view_id}"


def light_name(group: str, name: str) -> str:
    _require_kebab(group, name)
    return f"LGT_{group}_{name}"


def hotspot_name(hotspot_id: str) -> str:
    _require_kebab(hotspot_id)
    return f"HOT_{hotspot_id}"


def door_name(target: str) -> str:
    _require_kebab(target)
    return f"DOOR_{target}"


def parse_material(name: str) -> tuple[str, str] | None:
    match = PATTERNS["material"].match(name)
    return (match.group(1), match.group(2)) if match else None


def parse_lod(name: str) -> tuple[str, int] | None:
    match = LOD_PATTERN.match(name)
    return (match.group(1), int(match.group(2))) if match else None


# --- Per-file uniqueness --------------------------------------------------------------
# Blender object/collection names are unique per .blend, but every environment needs
# e.g. CAM_overview and LYR_floor. Inside studio.blend names carry a "~<env-id>" scope
# suffix; the export job strips it (in a throwaway session) so glTF node names are clean.

SCOPE_SEPARATOR = "~"


def scoped(name: str, env_id: str) -> str:
    _require_kebab(env_id)
    if SCOPE_SEPARATOR in name:
        raise ValueError(f"'{name}' is already scoped")
    return f"{name}{SCOPE_SEPARATOR}{env_id}"


def unscoped(name: str) -> str:
    """Strips the scope suffix and any Blender duplicate suffix (.001)."""
    base = name.split(SCOPE_SEPARATOR, 1)[0]
    return re.sub(r"\.\d{3}$", "", base)


def scope_of(name: str) -> str | None:
    if SCOPE_SEPARATOR not in name:
        return None
    return re.sub(r"\.\d{3}$", "", name.split(SCOPE_SEPARATOR, 1)[1])
