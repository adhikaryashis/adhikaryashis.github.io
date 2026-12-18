"""Pure helpers: tree skeletons, lightmap packing, PNG writer, fly-through loop, model fitting."""

import math
import struct
import zlib

import pytest

from studio_bpy import lightmap
from studio_bpy.branching import TreeParams, bounds, grow
from studio_bpy.layout import model_choice, model_scale
from studio_bpy.lightmap import closed_loop, contract_property, normalisation_scale, pack_rects, png16


def _distance_to_branch(point, branch):
    best = math.inf
    for a, b in zip(branch.points, branch.points[1:], strict=False):
        ab = [b[i] - a[i] for i in range(3)]
        ap = [point[i] - a[i] for i in range(3)]
        denom = sum(v * v for v in ab) or 1e-12
        t = max(0.0, min(1.0, sum(ab[i] * ap[i] for i in range(3)) / denom))
        closest = [a[i] + ab[i] * t for i in range(3)]
        best = min(best, math.dist(point, closest))
    return best


def test_tree_fits_its_box_and_branches_recursively():
    skeleton = grow(TreeParams(height=4.2, spread=3.0, seed=3, children=(4, 5), leaves_per_twig=26))
    lo, hi = bounds(skeleton)
    assert hi[2] == pytest.approx(4.2, rel=0.01)
    assert max(abs(lo[0]), abs(hi[0]), abs(lo[1]), abs(hi[1])) <= 1.5 * 1.02
    assert {b.depth for b in skeleton.branches} == {0, 1, 2, 3}
    assert len(skeleton.leaves) > 2000


def test_every_child_branch_and_leaf_is_attached():
    skeleton = grow(TreeParams(height=3.0, spread=2.0, seed=9, leaves_per_twig=6))
    by_depth = {d: [b for b in skeleton.branches if b.depth == d] for d in range(4)}
    for depth in (1, 2, 3):
        for child in by_depth[depth]:
            parents = by_depth[depth - 1]
            start = child.points[0]
            gap = min(_distance_to_branch(start, p) for p in parents)
            assert gap < 1e-6, "a branch must start on its parent's axis"
    twigs = [b for b in skeleton.branches if b.depth >= 2]
    for leaf in skeleton.leaves[::25]:
        assert min(_distance_to_branch(leaf.base, t) for t in twigs) < 1e-6, "leaves sit on twigs"


def test_tree_is_deterministic():
    a = grow(TreeParams(height=2.0, spread=1.0, seed=4))
    b = grow(TreeParams(height=2.0, spread=1.0, seed=4))
    assert [x.points for x in a.branches] == [x.points for x in b.branches]


def test_pack_rects_never_overlaps_and_keeps_margins():
    sizes = [(1.0, 0.5), (0.2, 0.9), (0.3, 0.3), (2.0, 0.1), (0.05, 0.05)] * 6
    margin = 0.02
    placements, side = pack_rects(sizes, margin)
    boxes = []
    for (w, h), p in zip(sizes, placements, strict=True):
        rw, rh = (h, w) if p.rotated else (w, h)
        assert p.x >= margin - 1e-9 and p.y >= margin - 1e-9
        assert p.x + rw <= side + 1e-9 and p.y + rh <= side + 1e-9
        boxes.append((p.x - margin, p.y - margin, p.x + rw + margin, p.y + rh + margin))
    for i, a in enumerate(boxes):
        for b in boxes[i + 1 :]:
            assert a[2] <= b[0] + 1e-9 or b[2] <= a[0] + 1e-9 or a[3] <= b[1] + 1e-9 or b[3] <= a[1] + 1e-9


def test_png16_is_a_valid_16_bit_rgb_png():
    data = struct.pack(">6H", 0, 32768, 65535, 1, 2, 3)
    png = png16(2, 1, data)
    assert png.startswith(b"\x89PNG\r\n\x1a\n")
    width, height, depth, colour = struct.unpack(">IIBB", png[16:26])
    assert (width, height, depth, colour) == (2, 1, 16, 2)
    idat = png.index(b"IDAT")
    length = struct.unpack(">I", png[idat - 4 : idat])[0]
    assert zlib.decompress(png[idat + 4 : idat + 4 + length]) == b"\x00" + data
    with pytest.raises(ValueError):
        png16(3, 1, data)


def test_contract_and_scale():
    assert normalisation_scale([0.0, 2.5, 1.2]) == 2.5
    assert (
        contract_property(["floor", "walls"], 2.5)
        == '{"presets":["day","night"],"layers":["floor","walls"],"intensity":2.5}'
    )


def test_closed_loop_is_seamless_and_even():
    square = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    frames = closed_loop(square, 48)
    steps = [math.dist(a, b) for a, b in zip(frames, frames[1:] + frames[:1], strict=True)]
    assert max(steps) / min(steps) < 1.05
    assert math.dist(frames[0], square[0]) < 1e-9


def test_model_choice_and_scale():
    assert model_choice({"kind": "chair"}).key == "dining-chair"
    assert model_choice({"kind": "chair", "params": {"model": False}}) is None
    assert model_choice({"kind": "table", "params": {"base": "pedestal"}}).key == "bistro-table"
    assert model_choice({"kind": "table", "params": {"base": "slab"}}) is None
    assert model_choice({"kind": "plant", "slots": {"pot": "ceramic"}}).key == "potted-plant"
    assert model_choice({"kind": "plant", "slots": {"foliage": "planting"}, "params": {"pot": False}}) is None
    assert model_scale("height", (0.5, 0.5, 0.75), (0.4, 0.66, 0.4)) == pytest.approx(0.88)
    assert model_scale("footprint", (0.82, 0.99, 1.02), (0.85, 0.74, 0.85)) == pytest.approx(0.85 / 0.99)


def _loop_views():
    return [
        ((0.0, 0.0, 1.6), (4.0, 0.0, 1.4)),
        ((3.0, 1.0, 1.6), (3.0, 5.0, 1.2)),
        ((3.0, 4.0, 1.5), (-2.0, 4.0, 1.3)),
        ((0.0, 3.0, 1.6), (0.0, -2.0, 1.4)),
    ]


def test_camera_loop_is_seamless_constant_speed_and_eased():
    import math

    frames = 540
    loop = lightmap.camera_loop(_loop_views(), frames)
    assert len(loop) == frames
    positions = [p for p, _ in loop]
    directions = [d for _, d in loop]
    steps = [math.dist(positions[i], positions[(i + 1) % frames]) for i in range(frames)]
    turns = [
        math.acos(
            max(
                -1.0,
                min(
                    1.0, sum(a * b for a, b in zip(directions[i], directions[(i + 1) % frames], strict=True))
                ),
            )
        )
        for i in range(frames)
    ]
    combined = [s + 0.5 * t for s, t in zip(steps, turns, strict=True)]
    mean = sum(combined) / frames
    # Constant speed (metres + turn) including across the seam; the last frame is not frame 0 again.
    assert max(abs(c - mean) for c in combined) < 0.05 * mean
    assert steps[-1] > 0.2 * (sum(steps) / frames)
    # Unit look directions with eased turns: no frame turns much more than the average.
    assert all(abs(math.hypot(*d) - 1.0) < 1e-9 for d in directions)
    assert max(turns) < 4 * (sum(turns) / frames) + 1e-6
    # Heading changes smoothly: second difference of the turn rate stays small.
    assert max(abs(turns[(i + 1) % frames] - turns[i]) for i in range(frames)) < 0.01


def test_preset_lightmaps():
    assert lightmap.preset_lightmap("afternoon") == ("day", 1.0)
    assert lightmap.preset_lightmap("golden-hour") == ("day", 0.82)
    assert lightmap.preset_lightmap("evening") == ("night", 0.8)
    assert {m for m, _ in lightmap.PRESET_LIGHTMAP.values()} == set(lightmap.PRESETS)
