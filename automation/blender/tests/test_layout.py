import math

import pytest

from studio_bpy import layout
from studio_bpy.geometry import Opening, blender_to_gltf, gltf_to_blender, panel_box, wall_panels


def test_axis_conversion_round_trip():
    point = (1.0, 2.0, -3.0)
    assert gltf_to_blender(point) == (1.0, 3.0, 2.0)
    assert blender_to_gltf(gltf_to_blender(point)) == point


def test_item_transform_and_size():
    item = {"id": "sofa", "position": [1, 0, 2], "rotation": 90, "size": [2, 0.7, 1]}
    t = layout.item_transform(item)
    assert t.location == (1.0, -2.0, 0.0) and t.rotation_z_deg == 90
    assert layout.item_size(item) == (2.0, 0.7, 1.0)
    with pytest.raises(ValueError):
        layout.item_size({"id": "x", "size": [1, 0, 1]})
    with pytest.raises(ValueError):
        layout.item_transform({"id": "x", "position": [0, 0]})


def test_footprint_rotates():
    item = {"id": "c", "position": [0, 0, 0], "rotation": 90, "size": [4, 1, 0.5]}
    x0, x1, z0, z1 = layout.footprint(item)
    assert math.isclose(x1 - x0, 0.5) and math.isclose(z1 - z0, 4)


def test_instance_key_is_stable_and_material_sensitive():
    a = {"kind": "chair", "size": [0.5, 0.8, 0.5]}
    key = layout.instance_key(a, {"frame": "MAT_joinery__walnut"})
    assert key == layout.instance_key(dict(a), {"frame": "MAT_joinery__walnut"})
    assert key != layout.instance_key(a, {"frame": "MAT_joinery__natural-oak"})
    assert key.startswith("chair-")


def test_spread_and_flutes():
    assert layout.spread(4, 4.0) == [-1.5, -0.5, 0.5, 1.5]
    assert layout.spread(0, 1.0) == []
    with pytest.raises(ValueError):
        layout.spread(2, 1.0, margin=1.0)
    flutes = layout.flute_centres(1.0, 0.3)
    assert len(flutes) == 3 and math.isclose(flutes[1], 0.0, abs_tol=1e-9)
    with pytest.raises(ValueError):
        layout.flute_centres(1.0, 0)


def test_mullions():
    assert layout.mullion_positions(6.0, 3) == [-1.0, 1.0]
    assert layout.mullion_positions(2.0, 1) == []
    with pytest.raises(ValueError):
        layout.mullion_positions(2.0, 0)


def test_wall_panels_leave_openings():
    panels = wall_panels(10.0, 3.0, [Opening(0.0, 2.0, 1.0, 2.5)])
    covered = sum(p.width * p.height for p in panels)
    assert math.isclose(covered, 10 * 3 - 2 * 1.5)
    with pytest.raises(ValueError):
        wall_panels(4.0, 3.0, [Opening(0.0, 2.0, 0.0, 2.0), Opening(0.5, 2.0, 0.0, 2.0)])
    center, size = panel_box("east", panels[0], 8.0, 6.0, 0.25)
    assert size[0] == 0.25 and math.isclose(center[0], 4.125)


def test_portal_sequence_tapers_and_nests():
    config = {
        "count": 4,
        "firstZ": 2.0,
        "spacing": 3.0,
        "outer": [7, 8],
        "aperture": [4, 6],
        "depth": 0.9,
        "taper": 0.2,
        "nested": {"inset": 0.3, "depth": 0.4},
    }
    frames = layout.portal_sequence(config)
    assert [f.z for f in frames] == [2.0, -1.0, -4.0, -7.0]
    assert frames[0].aperture_w == 4 and math.isclose(frames[-1].aperture_w, 3.2)
    assert frames[0].nested == (pytest.approx(3.4), pytest.approx(5.7), 0.4)
    with pytest.raises(ValueError):
        layout.portal_sequence({**config, "aperture": [8, 6]})
    with pytest.raises(ValueError):
        layout.portal_sequence({**config, "taper": 0.6})


def test_ceiling_slabs_leave_skylight_gaps():
    frames = layout.portal_sequence(
        {"count": 3, "firstZ": 0.0, "spacing": 3.0, "outer": [7, 8], "aperture": [4, 6], "depth": 1.0}
    )
    spans = layout.ceiling_slabs(frames, gap=0.5, start_z=4.0)
    assert spans[0] == (4.0, 0.5)
    assert spans[1] == (-1.0, -2.5)
    assert all(near > far for near, far in spans)


def test_room_checks():
    dims = {"width": 8, "depth": 6, "height": 3}
    assert layout.room_bounds(dims) == ((-4, 0.0, -3), (4, 3, 3))
    inside = {"id": "a", "position": [0, 0, 0], "size": [1, 1, 1]}
    outside = {"id": "b", "position": [3.9, 0, 0], "size": [1, 1, 1]}
    exterior = {"id": "c", "position": [20, 0, 0], "size": [1, 1, 1], "exterior": True}
    assert layout.items_outside_room({"items": [inside, outside, exterior]}, dims) == ["b"]
    assert layout.inside_bounds((0, 1, 0), (-1, 0, -1), (1, 2, 1))
    assert layout.scale_matches(dims, (8.5, 3.4, 6.5))
    assert not layout.scale_matches(dims, (800, 300, 600))


def test_repo_layouts_are_consistent(repo_root):
    from studio_bpy.spec import load_spec

    for env_id in ("living-pavilion", "dining-gallery", "hospitality-lounge", "hero-portal"):
        spec = load_spec(repo_root, env_id)
        if spec.layout.get("shell"):
            assert layout.items_outside_room(spec.layout, spec.env["dimensions"]) == []
        for item in spec.layout["items"]:
            layout.item_size(item)
