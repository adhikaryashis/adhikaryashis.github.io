import copy

import pytest

from studio_bpy.spec import BuildSpec, SpecError, check_spec, load_spec


def test_repo_specs_load(repo_root):
    spec = load_spec(repo_root, "living-pavilion")
    assert spec.material_for("floor") == "MAT_floor__travertine"
    assert spec.material_for("glass") == "MAT_glass__clear"
    with pytest.raises(SpecError):
        spec.material_for("nonexistent")


def test_spec_errors(repo_root):
    good = load_spec(repo_root, "dining-gallery")
    layout = copy.deepcopy(good.layout)
    layout["items"].append({"id": "Bad Id", "kind": "spaceship", "layer": "roof", "slot": "mystery"})
    layout["shell"]["openings"] = [o for o in layout["shell"]["openings"] if o.get("type") != "door"]
    broken = BuildSpec(env=good.env, layout=layout, library=good.library, slot_defaults=good.slot_defaults)
    with pytest.raises(SpecError) as error:
        check_spec(broken)
    message = str(error.value)
    for fragment in ("unknown kind", "unknown layer", "not kebab-case", "unknown slot", "no door opening"):
        assert fragment in message


def test_invalid_env_id(repo_root):
    with pytest.raises(SpecError):
        load_spec(repo_root, "../etc")
