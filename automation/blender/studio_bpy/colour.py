"""Colour helpers (pure)."""

from __future__ import annotations

import math


def hex_to_srgb(value: str) -> tuple[float, float, float]:
    text = value.lstrip("#")
    if len(text) != 6:
        raise ValueError(f"Expected #rrggbb, got {value}")
    return tuple(int(text[i : i + 2], 16) / 255 for i in (0, 2, 4))  # type: ignore[return-value]


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear(value: str) -> tuple[float, float, float]:
    r, g, b = hex_to_srgb(value)
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b))


def multiply(a: tuple[float, float, float], b: tuple[float, float, float]) -> tuple[float, float, float]:
    return (a[0] * b[0], a[1] * b[1], a[2] * b[2])


def kelvin_to_linear(kelvin: float) -> tuple[float, float, float]:
    """Approximate blackbody colour (Tanner Helland fit), returned in linear RGB normalised to max 1."""
    t = max(1000.0, min(40000.0, kelvin)) / 100
    if t <= 66:
        r = 255.0
        g = 99.4708025861 * math.log(t) - 161.1195681661
        b = 0.0 if t <= 19 else 138.5177312231 * math.log(t - 10) - 305.0447927307
    else:
        r = 329.698727446 * (t - 60) ** -0.1332047592
        g = 288.1221695283 * (t - 60) ** -0.0755148492
        b = 255.0
    srgb = [max(0.0, min(255.0, c)) / 255 for c in (r, g, b)]
    linear = [srgb_to_linear(c) for c in srgb]
    peak = max(linear) or 1.0
    return (linear[0] / peak, linear[1] / peak, linear[2] / peak)


def estimate_kelvin(rgb: tuple[float, float, float], low: float = 1500.0, high: float = 20000.0) -> float:
    """Colour temperature whose blackbody blue/red ratio matches ``rgb`` (linear), clamped to [low, high]."""
    r, _, b = rgb
    if r <= 0 or b <= 0:
        return low if b <= 0 else high
    target = math.log(b / r)
    best, best_err = low, float("inf")
    k = low
    while k <= high:
        kr, _, kb = kelvin_to_linear(k)
        err = abs(math.log(max(kb, 1e-6) / kr) - target)
        if err < best_err:
            best, best_err = k, err
        k *= 1.01
    return best


def white_point(measured_kelvin: float, amount: float, neutral: float = 6500.0) -> float:
    """View white point (K) neutralising ``amount`` (0–1) of a cast, interpolated in mired."""
    neutral_mired = 1e6 / neutral
    mired = neutral_mired + amount * (1e6 / measured_kelvin - neutral_mired)
    return 1e6 / mired
