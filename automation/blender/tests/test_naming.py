import pytest

from studio_bpy import naming


def test_builders_follow_conventions():
    assert naming.scene_name("living-pavilion") == "SCN_living-pavilion"
    assert naming.layer_name("floor") == "LYR_floor"
    assert naming.material_name("floor", "travertine") == "MAT_floor__travertine"
    assert naming.camera_name("overview") == "CAM_overview"
    assert naming.light_name("pendant", "table-1") == "LGT_pendant_table-1"
    assert naming.hotspot_name("sofa") == "HOT_sofa"
    assert naming.door_name("dining-gallery") == "DOOR_dining-gallery"


@pytest.mark.parametrize("bad", ["Sofa", "two words", "under_score", "-lead", ""])
def test_builders_reject_non_kebab(bad):
    with pytest.raises(ValueError):
        naming.camera_name(bad)


def test_unknown_layer_rejected():
    with pytest.raises(ValueError):
        naming.layer_name("roof")


@pytest.mark.parametrize(
    ("name", "ok"),
    [
        ("CAM_overview", True),
        ("CAM_Overview", False),
        ("MAT_floor__travertine", True),
        ("MAT_floor_travertine", False),
        ("LYR_walls", True),
        ("LYR_roof", False),
        ("LGT_pendant_dining-01", True),
        ("sofa", True),
        ("DOOR_", False),
    ],
)
def test_is_conventional(name, ok):
    assert naming.is_conventional(name) is ok


def test_parsers():
    assert naming.parse_material("MAT_stone__carrara-marble") == ("stone", "carrara-marble")
    assert naming.parse_material("Material") is None
    assert naming.parse_lod("chair_LOD2") == ("chair", 2)
    assert naming.parse_lod("chair") is None
    assert naming.classify("HOT_sofa") == "hotspot"
    assert naming.classify("sofa") is None


def test_scope_round_trip():
    scoped = naming.scoped("CAM_overview", "living-pavilion")
    assert scoped == "CAM_overview~living-pavilion"
    assert naming.unscoped(scoped) == "CAM_overview"
    assert naming.scope_of(scoped) == "living-pavilion"
    assert naming.unscoped("floor~hero-portal.001") == "floor"
    assert naming.scope_of("floor~hero-portal.003") == "hero-portal"
    assert naming.scope_of("LIB_chair-1234") is None
    with pytest.raises(ValueError):
        naming.scoped(scoped, "living-pavilion")
