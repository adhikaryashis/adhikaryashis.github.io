"""Recursive tapered branching skeletons for trees and plants (pure Python, no bpy).

A skeleton is a list of branches (polylines with a radius per point) plus leaf cards.
Every child branch starts *on* its parent's axis, inside the parent's tube, and every
leaf's base sits on a twig's axis, so nothing floats. Coordinates are Blender space
(Z up, metres) with the origin at the base centre.
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass, field

Vec3 = tuple[float, float, float]


def _add(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def _scale(a: Vec3, s: float) -> Vec3:
    return (a[0] * s, a[1] * s, a[2] * s)


def _dot(a: Vec3, b: Vec3) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _cross(a: Vec3, b: Vec3) -> Vec3:
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def norm(a: Vec3) -> Vec3:
    length = math.sqrt(_dot(a, a))
    if length < 1e-9:
        return (0.0, 0.0, 1.0)
    return (a[0] / length, a[1] / length, a[2] / length)


def perpendicular(d: Vec3) -> Vec3:
    """Any unit vector perpendicular to ``d`` (stable choice)."""
    helper = (0.0, 0.0, 1.0) if abs(d[2]) < 0.9 else (1.0, 0.0, 0.0)
    return norm(_cross(d, helper))


def rotate_about(v: Vec3, axis: Vec3, angle: float) -> Vec3:
    """Rodrigues rotation of ``v`` about the unit ``axis``."""
    c, s = math.cos(angle), math.sin(angle)
    cross = _cross(axis, v)
    dot = _dot(axis, v)
    return (
        v[0] * c + cross[0] * s + axis[0] * dot * (1 - c),
        v[1] * c + cross[1] * s + axis[1] * dot * (1 - c),
        v[2] * c + cross[2] * s + axis[2] * dot * (1 - c),
    )


@dataclass
class Branch:
    points: list[Vec3]
    radii: list[float]
    depth: int

    def length(self) -> float:
        return sum(math.dist(a, b) for a, b in zip(self.points, self.points[1:], strict=False))

    def at(self, t: float) -> tuple[Vec3, float, Vec3]:
        """Point, radius and unit direction at fraction ``t`` of the branch length."""
        t = max(0.0, min(1.0, t))
        segments = list(zip(self.points, self.points[1:], strict=False))
        lengths = [math.dist(a, b) for a, b in segments]
        target = t * sum(lengths)
        for index, ((a, b), seg) in enumerate(zip(segments, lengths, strict=True)):
            if target <= seg or index == len(segments) - 1:
                f = 0.0 if seg < 1e-9 else min(1.0, target / seg)
                point = _add(a, _scale((b[0] - a[0], b[1] - a[1], b[2] - a[2]), f))
                radius = self.radii[index] + (self.radii[index + 1] - self.radii[index]) * f
                return point, radius, norm((b[0] - a[0], b[1] - a[1], b[2] - a[2]))
            target -= seg
        raise AssertionError("unreachable")  # pragma: no cover


@dataclass
class Leaf:
    base: Vec3
    direction: Vec3  # unit, along the blade (base → tip)
    normal: Vec3  # unit, the card's face normal
    length: float
    width: float
    variant: int


@dataclass(frozen=True)
class TreeParams:
    height: float
    spread: float
    seed: int = 1
    #: Number of branching levels below the trunk/stems (the last level are twigs).
    levels: int = 3
    trunk_ratio: float = 0.42
    trunk_radius: float = 0.12
    #: Stems from the ground (1 = a single trunk; shrubs use several).
    stems: int = 1
    leaders: int = 4
    children: tuple[int, ...] = (4, 3, 3)
    leaves_per_twig: int = 14
    leaf_length: float = 0.12
    leaf_width: float = 0.045
    leaf_variants: int = 6
    gnarl: float = 0.22
    #: Upward bias added to each segment direction (olive: spreading, low).
    tropism: float = 0.12
    segments: tuple[int, ...] = (7, 5, 4, 3)
    min_radius: float = 0.004


@dataclass
class Skeleton:
    branches: list[Branch] = field(default_factory=list)
    leaves: list[Leaf] = field(default_factory=list)


def _grow_branch(
    start: Vec3, direction: Vec3, length: float, radius: float, depth: int, p: TreeParams, rng: random.Random
) -> Branch:
    n = p.segments[min(depth, len(p.segments) - 1)]
    step = length / n
    points = [start]
    radii = [radius]
    d = norm(direction)
    tip_radius = max(p.min_radius, radius * (0.35 if depth > 0 else 0.6))
    for i in range(1, n + 1):
        jitter = (rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))
        d = norm(_add(_add(d, _scale(jitter, p.gnarl)), (0.0, 0.0, p.tropism)))
        points.append(_add(points[-1], _scale(d, step)))
        radii.append(radius + (tip_radius - radius) * (i / n))
    return Branch(points, radii, depth)


def _child_direction(parent_dir: Vec3, azimuth: float, angle: float) -> Vec3:
    side = rotate_about(perpendicular(parent_dir), parent_dir, azimuth)
    return norm(rotate_about(parent_dir, norm(_cross(parent_dir, side)), angle))


def _leaves_on(twig: Branch, p: TreeParams, rng: random.Random, out: list[Leaf]) -> None:
    count = p.leaves_per_twig
    for i in range(count):
        t = 0.3 + 0.7 * (i / max(1, count - 1))
        point, _, tangent = twig.at(t)
        if i == count - 1:
            blade = tangent
        else:
            around = rotate_about(perpendicular(tangent), tangent, math.radians(137.5 * i))
            blade = norm(_add(_add(_scale(tangent, 0.55), _scale(around, 0.85)), (0.0, 0.0, -0.1)))
        side = norm(_cross(blade, (0.0, 0.0, 1.0))) if abs(blade[2]) < 0.95 else perpendicular(blade)
        normal = norm(_cross(side, blade))
        normal = rotate_about(normal, blade, rng.uniform(-0.6, 0.6))
        size = rng.uniform(0.8, 1.15)
        out.append(
            Leaf(
                point,
                blade,
                normal,
                p.leaf_length * size,
                p.leaf_width * size,
                rng.randrange(p.leaf_variants),
            )
        )


def grow(p: TreeParams) -> Skeleton:
    """Builds the skeleton and fits it to ``spread`` (canopy diameter) × ``height``."""
    rng = random.Random(p.seed)
    skeleton = Skeleton()
    roots: list[Branch] = []
    if p.stems <= 1:
        trunk = _grow_branch(
            (0.0, 0.0, 0.0),
            (rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), 1.0),
            p.height * p.trunk_ratio,
            p.trunk_radius,
            0,
            p,
            rng,
        )
        skeleton.branches.append(trunk)
        level_length = p.height * (1 - p.trunk_ratio) * 0.75
        for k in range(p.leaders):
            t = rng.uniform(0.72, 1.0)
            point, r, d = trunk.at(t)
            direction = _child_direction(
                d, 2 * math.pi * k / p.leaders + rng.uniform(-0.3, 0.3), math.radians(rng.uniform(28, 48))
            )
            roots.append(
                _grow_branch(point, direction, level_length * rng.uniform(0.8, 1.05), r * 0.62, 1, p, rng)
            )
    else:
        for k in range(p.stems):
            azimuth = 2 * math.pi * k / p.stems + rng.uniform(-0.4, 0.4)
            tilt = math.radians(rng.uniform(8, 32))
            base = (math.cos(azimuth) * p.trunk_radius, math.sin(azimuth) * p.trunk_radius, 0.0)
            direction = (
                math.cos(azimuth) * math.sin(tilt),
                math.sin(azimuth) * math.sin(tilt),
                math.cos(tilt),
            )
            roots.append(
                _grow_branch(
                    base, direction, p.height * rng.uniform(0.55, 0.7), p.trunk_radius * 0.5, 1, p, rng
                )
            )

    frontier = roots
    skeleton.branches.extend(roots)
    for level in range(1, p.levels + 1):
        is_last = level == p.levels
        if is_last:
            for twig in frontier:
                _leaves_on(twig, p, rng, skeleton.leaves)
            break
        count = p.children[min(level - 1, len(p.children) - 1)]
        next_frontier: list[Branch] = []
        for parent in frontier:
            plen = parent.length()
            for k in range(count):
                t = 0.35 + 0.6 * (k + rng.uniform(0.0, 0.8)) / count
                point, r, d = parent.at(t)
                azimuth = math.radians(137.5 * k) + rng.uniform(-0.4, 0.4)
                direction = _child_direction(d, azimuth, math.radians(rng.uniform(30, 55)))
                child = _grow_branch(
                    point,
                    direction,
                    plen * rng.uniform(0.5, 0.68),
                    max(p.min_radius, r * 0.62),
                    level + 1,
                    p,
                    rng,
                )
                next_frontier.append(child)
            # The parent's own tip continues as a twig-bearing branch on the last level.
            next_frontier_tip = parent if level + 1 == p.levels else None
            if next_frontier_tip is not None:
                next_frontier.append(next_frontier_tip)
        skeleton.branches.extend(b for b in next_frontier if b not in skeleton.branches)
        frontier = next_frontier
    _fit(skeleton, p)
    return skeleton


def _fit(skeleton: Skeleton, p: TreeParams) -> None:
    """Scales horizontally to the spread and vertically to the height (radii unchanged)."""
    tips: list[Vec3] = [pt for b in skeleton.branches for pt in b.points]
    tips += [_add(leaf.base, _scale(leaf.direction, leaf.length)) for leaf in skeleton.leaves]
    max_r = max(math.hypot(x, y) for x, y, _ in tips) or 1.0
    max_z = max(z for _, _, z in tips) or 1.0
    sxy = (p.spread / 2) / max_r
    sz = p.height / max_z

    def fit(v: Vec3) -> Vec3:
        return (v[0] * sxy, v[1] * sxy, v[2] * sz)

    for branch in skeleton.branches:
        branch.points = [fit(pt) for pt in branch.points]
    for leaf in skeleton.leaves:
        tip = fit(_add(leaf.base, _scale(leaf.direction, leaf.length)))
        leaf.base = fit(leaf.base)
        leaf.direction = norm((tip[0] - leaf.base[0], tip[1] - leaf.base[1], tip[2] - leaf.base[2]))


def bounds(skeleton: Skeleton) -> tuple[Vec3, Vec3]:
    points = [pt for b in skeleton.branches for pt in b.points]
    points += [_add(leaf.base, _scale(leaf.direction, leaf.length)) for leaf in skeleton.leaves]
    lo = tuple(min(pt[i] for pt in points) for i in range(3))
    hi = tuple(max(pt[i] for pt in points) for i in range(3))
    return lo, hi  # type: ignore[return-value]
