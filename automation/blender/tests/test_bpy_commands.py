"""bpy-dependent checks: run only inside Blender's Python, reported as skipped elsewhere."""

import pytest

bpy = pytest.importorskip("bpy", reason="bpy is only importable inside Blender")


def test_furniture_builders_produce_geometry():
    from studio_bpy import furniture

    template = furniture.BUILDERS["chair"](
        (0.5, 0.8, 0.5), {"frame": "MAT_a__b", "seat": "MAT_c__d"}, {}, 3.0
    )
    assert template.parts.order == ["MAT_a__b", "MAT_c__d"]
