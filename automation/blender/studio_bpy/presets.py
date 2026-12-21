"""Render lighting presets (pure data) for Cycles posters.

Each preset pairs a CC0 HDRI (sourced into assets/source/hdri/<preset>.hdr) with
a sun bearing relative to the environment's primary glazing, plus practical
(LGT_*) fixture levels. The runtime has its own real-time presets with the same ids.
"""

from __future__ import annotations

from dataclasses import dataclass

PRESET_IDS = ("morning", "afternoon", "golden-hour", "evening", "night")


@dataclass(frozen=True)
class RenderPreset:
    id: str
    #: Sun bearing offset (degrees) from the environment's glazing bearing.
    bearing_offset: float
    #: World (HDRI) strength multiplier.
    world_strength: float
    #: Practical (LGT_*) multiplier — 0 switches fixtures off.
    practicals: float
    #: Emissive multiplier for lamp shades / linear lights.
    emissive: float
    #: Target display-referred median luminance for auto exposure.
    target_median: float
    #: Align the HDRI's brightest point (the sun) to the bearing.
    align_sun: bool
    #: Sun lamp strength (W/m2) for crisp shadows; 0 = no sun lamp.
    sun_strength: float = 0.0
    #: Sun colour temperature (K).
    sun_kelvin: float = 5500.0
    #: Sun elevation (degrees) used when the HDRI has no usable sun.
    sun_elevation: float = 30.0
    #: View white point (K); below 6500 neutralises warm practicals so materials keep their colour.
    white_balance: float = 6500.0
    #: How bright the sky looks to the camera in stills; the light it casts is unchanged.
    visible_sky: float = 1.0


PRESETS: dict[str, RenderPreset] = {
    "morning": RenderPreset("morning", -50.0, 1.0, 0.0, 0.0, 0.40, True, 3.5, 4800.0, 14.0),
    "afternoon": RenderPreset("afternoon", 25.0, 1.0, 0.0, 0.0, 0.42, True, 4.5, 5600.0, 42.0),
    "golden-hour": RenderPreset("golden-hour", 10.0, 1.0, 0.25, 0.4, 0.38, True, 3.0, 3300.0, 7.0),
    "evening": RenderPreset("evening", 40.0, 0.6, 1.0, 1.0, 0.32, False, 0.0, 2800.0, 1.0, 4300.0),
    "night": RenderPreset(
        "night", 0.0, 0.6, 1.4, 1.4, 0.26, False, 0.0, 4000.0, -10.0, 3700.0, visible_sky=0.05
    ),
}


def get_preset(preset_id: str) -> RenderPreset:
    try:
        return PRESETS[preset_id]
    except KeyError as error:
        raise ValueError(f"Unknown lighting preset '{preset_id}'") from error


def exposure_correction(
    measured_median: float, target_median: float, gamma: float = 2.2, limit: float = 4.0
) -> float:
    """Exposure offset (stops) moving a display-referred median towards the target.

    Display values are ≈ linear^(1/gamma), so a ratio r in display space is r^gamma in
    linear space ⇒ Δstops = gamma · log2(target / measured). Clamped to ±limit.
    """
    import math

    if measured_median <= 1e-4:
        return limit
    stops = gamma * math.log2(target_median / measured_median)
    return max(-limit, min(limit, stops))


def exposure_with_highlights(
    measured_median: float,
    measured_high: float,
    target_median: float,
    ceiling: float = 0.82,
    max_drop: float = 1.0,
    gamma: float = 2.2,
    limit: float = 4.0,
) -> float:
    """Median-driven exposure (stops), pulled back when the bright regions would wash out.

    ``measured_high`` is a high display percentile of the same preview (e.g. the 95th, which
    covers a courtyard or a window wall). After the median correction it would read
    ``high · 2^(stops/gamma)``; if that exceeds ``ceiling`` the exposure drops by the stops
    needed to bring it back, by at most ``max_drop`` so a dark interior is not crushed.
    """
    import math

    stops = exposure_correction(measured_median, target_median, gamma, limit)
    predicted = max(measured_high, 1e-4) * 2.0 ** (stops / gamma)
    if predicted > ceiling:
        stops -= min(max_drop, gamma * math.log2(predicted / ceiling))
    return max(-limit, min(limit, stops))
