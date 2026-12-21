from studio_bpy.frames import drop_black_frames


def test_drops_black_and_unreadable_frames_only(tmp_path):
    levels = {"f_0000.png": 0.6, "f_0001.png": 0.0, "f_0002.png": None, "other.png": 0.0}
    for name in levels:
        (tmp_path / name).write_bytes(b"x")

    def brightness(path):
        if levels[path.name] is None:
            raise RuntimeError("truncated")
        return levels[path.name]

    assert drop_black_frames(tmp_path, brightness) == 2
    assert sorted(p.name for p in tmp_path.iterdir()) == ["f_0000.png", "other.png"]
