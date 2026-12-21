import math

import pytest

from studio_bpy import colour, geometry, presets


def test_hex_and_linear():
    assert colour.hex_to_srgb("#ff0000") == (1.0, 0.0, 0.0)
    assert colour.hex_to_linear("#ffffff") == (1.0, 1.0, 1.0)
    assert math.isclose(colour.srgb_to_linear(0.5), 0.214, abs_tol=1e-3)
    with pytest.raises(ValueError):
        colour.hex_to_srgb("#fff")


def test_kelvin_is_warm_to_cool():
    warm = colour.kelvin_to_linear(2700)
    cool = colour.kelvin_to_linear(9000)
    assert max(warm) == pytest.approx(1.0) and warm[0] > warm[2]
    assert cool[2] >= cool[0]


def test_presets_cover_schema_ids():
    assert set(presets.PRESETS) == set(presets.PRESET_IDS)
    assert presets.get_preset("night").sun_strength == 0
    # Only the night sky is dimmed for the camera in stills.
    assert [p for p, v in presets.PRESETS.items() if v.visible_sky < 1] == ["night"]
    with pytest.raises(ValueError):
        presets.get_preset("noon")


def test_exposure_correction():
    assert presets.exposure_correction(0.4, 0.4) == 0
    assert presets.exposure_correction(0.2, 0.4) == pytest.approx(2.2)
    assert presets.exposure_correction(0.0, 0.4) == 4.0
    assert presets.exposure_correction(1.0, 0.0001) == -4.0


def test_equirect_round_trip_and_sun_alignment():
    for u, v in ((0.1, 0.6), (0.75, 0.9), (0.5, 0.5)):
        d = geometry.equirect_uv_to_direction(u, v)
        assert geometry.direction_to_equirect_uv(d) == pytest.approx((u, v))
    sun_uv = (0.3, 0.7)
    theta = geometry.world_rotation_for_sun(sun_uv, 90.0)
    d = geometry.equirect_uv_to_direction(*sun_uv)
    rotated = (
        math.cos(-theta) * d[0] - math.sin(-theta) * d[1],
        math.sin(-theta) * d[0] + math.cos(-theta) * d[1],
    )
    target = geometry.bearing_to_blender_direction(90.0, 0.0)
    assert math.atan2(rotated[1], rotated[0]) == pytest.approx(math.atan2(target[1], target[0]))


def test_look_at():
    assert geometry.look_at_direction((0, 0, 0), (0, 0, -2)) == (0, 0, -1)
    with pytest.raises(ValueError):
        geometry.look_at_direction((1, 1, 1), (1, 1, 1))
    assert len(geometry.portal_ring(7, 8, 4, 6)) == 3


def test_exposure_with_highlights_pulls_back_washed_out_views():
    # Nothing bright: identical to the median correction.
    assert presets.exposure_with_highlights(0.2, 0.35, 0.4) == pytest.approx(2.2)
    # A bright courtyard that the median lift would push past the ceiling is held back.
    lifted = presets.exposure_with_highlights(0.1, 0.3, 0.3)
    assert lifted < presets.exposure_correction(0.1, 0.3)
    assert 0.3 * 2 ** (lifted / 2.2) == pytest.approx(0.82, rel=1e-3)
    # The pull-back is limited so a dark interior is not crushed.
    assert presets.exposure_with_highlights(0.05, 1.0, 0.3) == pytest.approx(
        presets.exposure_correction(0.05, 0.3) - 1.0
    )


def test_estimate_kelvin_and_white_point():
    from studio_bpy.colour import estimate_kelvin, kelvin_to_linear, white_point

    for kelvin in (2000.0, 2700.0, 4000.0, 9000.0):
        assert estimate_kelvin(kelvin_to_linear(kelvin)) == pytest.approx(kelvin, rel=0.03)
    assert white_point(2700.0, 0.0) == pytest.approx(6500.0)
    assert white_point(2700.0, 1.0) == pytest.approx(2700.0)
    assert 2700.0 < white_point(2700.0, 0.7) < 6500.0
