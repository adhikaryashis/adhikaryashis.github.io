from types import SimpleNamespace

from studio_bpy.stamps import disable_stamps


def test_every_stamp_field_is_switched_off() -> None:
    render = SimpleNamespace(use_stamp_filename=True, use_stamp_date=True, use_sequencer=True)
    disable_stamps(render)
    assert not render.use_stamp_filename
    assert not render.use_stamp_date
    assert render.use_sequencer
