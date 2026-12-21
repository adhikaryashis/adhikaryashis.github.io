"""Pure device-selection rules for the bake (no bpy needed)."""

import pytest

from studio_bpy.devices import pick_backend, use_device
from studio_bpy.job import JobError


def test_optix_wins_over_cuda():
    assert pick_backend({"OPTIX": ["gpu"], "CUDA": ["gpu"]}) == "OPTIX"


def test_cuda_when_optix_is_empty():
    assert pick_backend({"OPTIX": [], "CUDA": ["gpu"]}) == "CUDA"


def test_hip_alone():
    assert pick_backend({"HIP": ["gpu"]}) == "HIP"


def test_nothing_available():
    assert pick_backend({"OPTIX": [], "CUDA": [], "HIP": []}) is None


def test_unknown_device_is_rejected():
    with pytest.raises(JobError):
        use_device("tpu")
