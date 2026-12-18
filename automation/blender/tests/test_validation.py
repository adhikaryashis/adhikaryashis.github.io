from studio_bpy.validation import status_of, validate_snapshot

ENV = {
    "id": "room",
    "dimensions": {"width": 8, "depth": 6, "height": 3},
    "viewpoints": [{"id": "overview"}],
    "hotspots": [{"id": "sofa"}],
    "connections": [{"target": "other-room"}],
    "layers": [{"id": "floor"}, {"id": "walls"}],
    "materialSlots": [{"id": "floor"}],
}


def snapshot(**overrides):
    base = {
        "scene": "SCN_room",
        "unitScale": 1.0,
        "lengthUnit": "METERS",
        "objects": [
            {
                "name": "floor",
                "type": "MESH",
                "triangles": 12,
                "materials": ["MAT_floor__oak"],
                "scale": [1, 1, 1],
            }
        ],
        "cameras": ["CAM_overview"],
        "hotspots": ["HOT_sofa"],
        "doors": ["DOOR_other-room"],
        "layers": ["LYR_floor", "LYR_walls"],
        "materials": ["MAT_floor__oak"],
        "images": [{"name": "a", "path": "//../source/a.jpg", "exists": True, "packed": False}],
        "layerBounds": {"LYR_walls": {"min": [-4.2, 0, -3.2], "max": [4.2, 3, 3.2]}},
        "triangles": 12,
    }
    base.update(overrides)
    return base


def codes(issues):
    return {i["code"] for i in issues}


def test_clean_snapshot_passes():
    issues = validate_snapshot(snapshot(), ENV)
    assert issues == [] and status_of(issues) == "passed"


def test_missing_nodes_and_bad_names():
    issues = validate_snapshot(
        snapshot(
            cameras=[],
            hotspots=[],
            doors=[],
            layers=["LYR_floor"],
            scene="Scene",
            objects=[
                {"name": "CAM_Bad", "type": "EMPTY"},
                {"name": "Camera", "type": "CAMERA"},
                {"name": "Lamp", "type": "LIGHT"},
            ],
        ),
        ENV,
    )
    assert {
        "SCENE_NAME",
        "CAMERA_MISSING",
        "NO_CAMERA",
        "HOTSPOT_MISSING",
        "DOOR_MISSING",
        "LAYER_EMPTY",
        "NAME_CONVENTION",
        "LIGHT_NAME",
        "CAMERA_NAME",
    } <= codes(issues)
    assert status_of(issues) == "failed"


def test_materials_images_scale_and_units():
    issues = validate_snapshot(
        snapshot(
            materials=["Material", "MAT_mystery__x"],
            images=[{"name": "p", "path": "C:/abs.jpg", "exists": False, "packed": True}],
            layerBounds={"LYR_walls": {"min": [-400, 0, -300], "max": [400, 300, 300]}},
            unitScale=0.01,
            objects=[
                {"name": "empty-mesh", "type": "MESH", "triangles": 0, "materials": [], "scale": [2, 1, 1]},
                {"name": "dup", "type": "EMPTY"},
                {"name": "dup", "type": "EMPTY"},
            ],
            triangles=999,
        ),
        ENV,
        max_triangles=100,
    )
    assert {
        "MATERIAL_NAME",
        "MATERIAL_SLOT_UNKNOWN",
        "IMAGE_PACKED",
        "IMAGE_MISSING",
        "IMAGE_ABSOLUTE_PATH",
        "SCALE_MISMATCH",
        "UNIT_SCALE",
        "EMPTY_MESH",
        "NO_MATERIAL",
        "OBJECT_SCALE",
        "DUPLICATE_NAME",
        "TRIANGLES_HIGH",
    } <= codes(issues)


def test_warning_only_status():
    issues = validate_snapshot(snapshot(layers=["LYR_floor", "LYR_walls", "LYR_decor"]), ENV)
    assert codes(issues) == {"LAYER_UNDECLARED"} and status_of(issues) == "passed-with-warnings"
