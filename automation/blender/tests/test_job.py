import json

import pytest

from studio_bpy.job import (
    COMMANDS,
    JobError,
    JobLog,
    load_job,
    parse_cli_args,
    parse_job,
    write_done,
    write_result,
)


def job_data(tmp_path, **overrides):
    data = {
        "jobId": "j1",
        "command": "probe",
        "repoRoot": str(tmp_path),
        "outputDir": str(tmp_path / "out"),
        "params": {},
    }
    data.update(overrides)
    return data


def test_parse_valid_job(tmp_path):
    job = parse_job(job_data(tmp_path, blendFile="assets/blender/studio.blend", params={"envIds": "all"}))
    assert job.command == "probe"
    assert job.blend_file == tmp_path / "assets/blender/studio.blend"
    assert job.params == {"envIds": "all"}


@pytest.mark.parametrize("missing", ["jobId", "command", "repoRoot", "outputDir"])
def test_missing_fields_rejected(tmp_path, missing):
    data = job_data(tmp_path)
    del data[missing]
    with pytest.raises(JobError):
        parse_job(data)


def test_unknown_command_and_bad_params(tmp_path):
    with pytest.raises(JobError):
        parse_job(job_data(tmp_path, command="rm-rf"))
    with pytest.raises(JobError):
        parse_job(job_data(tmp_path, params=[1, 2]))


def test_all_pipeline_commands_known():
    assert set(COMMANDS) >= {"build-scene", "inspect-scene", "validate-scene", "export-glb", "render"}


def test_repo_path_refuses_escape(tmp_path):
    job = parse_job(job_data(tmp_path))
    assert job.repo_path("assets/x.glb") == (tmp_path / "assets/x.glb").resolve()
    with pytest.raises(JobError):
        job.repo_path("../outside.txt")


def test_cli_args():
    assert str(parse_cli_args(["blender", "-b", "--", "--job", "a/job.json"])).endswith("job.json")
    with pytest.raises(JobError):
        parse_cli_args(["blender", "-b"])
    with pytest.raises(JobError):
        parse_cli_args(["blender", "--", "--nope"])


def test_load_job_errors(tmp_path):
    bad = tmp_path / "job.json"
    bad.write_text("[1]", encoding="utf-8")
    with pytest.raises(JobError):
        load_job(bad)
    with pytest.raises(JobError):
        load_job(tmp_path / "missing.json")
    good = tmp_path / "good.json"
    good.write_text(json.dumps(job_data(tmp_path)), encoding="utf-8")
    assert load_job(good).job_id == "j1"


def test_result_log_and_sentinel(tmp_path):
    out = tmp_path / "out"
    write_result(out, ok=True, data={"a": 1}, started=0.0)
    payload = json.loads((out / "result.json").read_text("utf-8"))
    assert payload["ok"] is True and payload["data"] == {"a": 1} and "durationSeconds" in payload
    write_result(out, ok=False, error="boom", trace="tb")
    payload = json.loads((out / "result.json").read_text("utf-8"))
    assert payload == {**payload, "ok": False, "error": "boom", "trace": "tb"}
    log = JobLog(out)
    log("hello")
    log.close()
    assert "hello" in (out / "log.txt").read_text("utf-8")
    write_done(out)
    assert (out / "done").exists()
