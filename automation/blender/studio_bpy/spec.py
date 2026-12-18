"""Loads and checks an environment's build inputs (pure — no bpy).

Inputs:
  assets/environments/<id>/environment.json   (zod-validated in Node; light checks here)
  assets/environments/<id>/layout.json        (room shell, openings, items)
  assets/materials/library.json               (material library)
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .geometry import WALLS
from .naming import LAYER_IDS, is_kebab, material_name

ITEM_KINDS = (
    "box",
    "cylinder",
    "sphere",
    "sofa",
    "armchair",
    "lounge-chair",
    "chair",
    "stool",
    "table",
    "credenza",
    "storage-wall",
    "island",
    "bar",
    "back-bar",
    "column",
    "banquette",
    "rug",
    "floor-lamp",
    "pendant-linear",
    "pendant-globe",
    "wall-light",
    "vase",
    "bowl",
    "books",
    "plant",
    "tree",
    "artwork",
    "cove-light",
    "downlight",
    "pool",
    "cantilever-bench",
    "ribbed-vault",
)

FIXED_SLOTS = {
    # Non-swappable materials (not offered in material pickers).
    "glass": "clear",
    "light": "warm",
    "planting": "foliage",
    "bark": "olive",
    "ceramic": "stoneware",
    "art": "canvas",
    "paving": "travertine",
    "soil": "earth",
    "water": "still",
    "onyx": "honey",
    "diffuser": "opal",
    "bulb": "warm",
    # Sourced Poly Haven models keep their own materials: MAT_model__<model>-<n>.
}
SOURCED_SLOTS = {"model"}


class SpecError(ValueError):
    pass


@dataclass
class BuildSpec:
    env: dict[str, Any]
    layout: dict[str, Any]
    library: dict[str, dict[str, Any]]
    slot_defaults: dict[str, str] = field(default_factory=dict)

    @property
    def env_id(self) -> str:
        return self.env["id"]

    def material_for(self, slot: str) -> str:
        """MAT_<slot>__<variant> for an environment slot (authored default) or a fixed slot."""
        if slot in self.slot_defaults:
            return material_name(slot, self.slot_defaults[slot])
        if slot in FIXED_SLOTS:
            return material_name(slot, FIXED_SLOTS[slot])
        raise SpecError(f"{self.env_id}: unknown material slot '{slot}'")


def load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def load_spec(repo_root: Path, env_id: str) -> BuildSpec:
    if not is_kebab(env_id):
        raise SpecError(f"Invalid environment id '{env_id}'")
    base = repo_root / "assets" / "environments" / env_id
    env = load_json(base / "environment.json")
    layout = load_json(base / "layout.json")
    library_list = load_json(repo_root / "assets" / "materials" / "library.json")
    library = {m["id"]: m for m in library_list}
    spec = BuildSpec(env=env, layout=layout, library=library)
    spec.slot_defaults = {slot["id"]: slot["default"] for slot in env.get("materialSlots", [])}
    check_spec(spec)
    return spec


def _slots_used(layout: dict[str, Any]) -> set[str]:
    used: set[str] = set()
    shell = layout.get("shell")
    if shell:
        used.update(shell.get("materials", {}).values())
    for item in layout.get("items", []):
        used.update(item.get("slots", {}).values())
        if "slot" in item:
            used.add(item["slot"])
    portals = layout.get("portals") or {}
    used.update(portals.get("materials", {}).values())
    ceiling = portals.get("ceiling") or {}
    if "slot" in ceiling:
        used.add(ceiling["slot"])
    return used


def check_spec(spec: BuildSpec) -> list[str]:
    """Raises SpecError on structural problems; returns warnings."""
    env, layout = spec.env, spec.layout
    errors: list[str] = []
    warnings: list[str] = []
    if env.get("blender", {}).get("scene") != f"SCN_{env.get('id')}":
        errors.append("blender.scene must be SCN_<id>")
    for slot in env.get("materialSlots", []):
        for option in slot["options"]:
            if option not in spec.library:
                errors.append(f"slot '{slot['id']}' offers unknown material '{option}'")
    for slot in _slots_used(layout):
        if slot not in spec.slot_defaults and slot not in FIXED_SLOTS:
            errors.append(f"layout uses unknown slot '{slot}'")
    declared_layers = {layer["id"] for layer in env.get("layers", [])}
    for item in layout.get("items", []):
        if item.get("kind") not in ITEM_KINDS:
            errors.append(f"item '{item.get('id')}' has unknown kind '{item.get('kind')}'")
        layer = item.get("layer")
        if layer not in LAYER_IDS:
            errors.append(f"item '{item.get('id')}' has unknown layer '{layer}'")
        elif declared_layers and layer not in declared_layers:
            errors.append(f"item '{item.get('id')}' uses layer '{layer}' not declared in environment.json")
        if not is_kebab(str(item.get("id", ""))):
            errors.append(f"item id '{item.get('id')}' is not kebab-case")
    ids = [item.get("id") for item in layout.get("items", [])]
    duplicates = {i for i in ids if ids.count(i) > 1}
    if duplicates:
        errors.append(f"duplicate item ids: {', '.join(sorted(duplicates))}")
    shell = layout.get("shell")
    if shell:
        for opening in shell.get("openings", []):
            if opening.get("wall") not in WALLS:
                errors.append(f"opening on unknown wall '{opening.get('wall')}'")
            if opening.get("type") == "door" and not opening.get("target"):
                errors.append("door openings need a target environment")
        targets = {c["target"] for c in env.get("connections", [])}
        doors = {o.get("target") for o in shell.get("openings", []) if o.get("type") == "door"}
        for missing in sorted(targets - doors):
            errors.append(f"connection to '{missing}' has no door opening")
    if errors:
        raise SpecError(f"{env.get('id')}: " + "; ".join(errors))
    return warnings
