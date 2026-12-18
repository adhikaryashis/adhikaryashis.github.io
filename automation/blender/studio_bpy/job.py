"""File-based job protocol (pure Python — no bpy).

The Microsoft Store build of Blender is started through an app-execution alias
that forwards no stdout, so every job communicates through files:

    <outputDir>/result.json   structured result (ok, data | error)
    <outputDir>/log.txt       human-readable log
    <outputDir>/done          sentinel written last (even on failure)

Invocation::

    blender -b --factory-startup --python automation/blender/run.py -- --job <job.json>
"""

from __future__ import annotations

import json
import os
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

COMMANDS = (
    "probe",
    "build-scene",
    "inspect-scene",
    "validate-scene",
    "export-glb",
    "render",
    "bake",
    "flythrough",
)


class JobError(ValueError):
    """Raised for malformed jobs."""


@dataclass(frozen=True)
class Job:
    job_id: str
    command: str
    repo_root: Path
    output_dir: Path
    blend_file: Path | None
    params: dict[str, Any] = field(default_factory=dict)

    def repo_path(self, relative: str) -> Path:
        """Resolves a repo-relative POSIX path, refusing escapes outside the repository."""
        candidate = (self.repo_root / relative).resolve()
        root = self.repo_root.resolve()
        if candidate != root and root not in candidate.parents:
            raise JobError(f"Path escapes repository: {relative}")
        return candidate


def parse_cli_args(argv: list[str]) -> Path:
    """Returns the job file from argv (everything after ``--``)."""
    if "--" not in argv:
        raise JobError("Expected '-- --job <file>' after Blender arguments")
    rest = argv[argv.index("--") + 1 :]
    if len(rest) < 2 or rest[0] != "--job":
        raise JobError("Usage: ... -- --job <job.json>")
    return Path(rest[1])


def parse_job(data: dict[str, Any]) -> Job:
    for key in ("jobId", "command", "repoRoot", "outputDir"):
        if not isinstance(data.get(key), str) or not data[key]:
            raise JobError(f"Job is missing '{key}'")
    if data["command"] not in COMMANDS:
        raise JobError(f"Unknown command '{data['command']}' (expected one of {', '.join(COMMANDS)})")
    params = data.get("params", {})
    if not isinstance(params, dict):
        raise JobError("'params' must be an object")
    blend = data.get("blendFile")
    return Job(
        job_id=data["jobId"],
        command=data["command"],
        repo_root=Path(data["repoRoot"]),
        output_dir=Path(data["outputDir"]),
        blend_file=Path(data["repoRoot"]) / blend if isinstance(blend, str) and blend else None,
        params=params,
    )


def load_job(path: Path) -> Job:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise JobError(f"Cannot read job file {path}: {error}") from error
    if not isinstance(data, dict):
        raise JobError("Job file must contain a JSON object")
    return parse_job(data)


def write_result(
    output_dir: Path,
    *,
    ok: bool,
    data: Any = None,
    error: str | None = None,
    trace: str | None = None,
    started: float | None = None,
) -> Path:
    output_dir.mkdir(parents=True, exist_ok=True)
    payload: dict[str, Any] = {"ok": ok, "finishedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    if started is not None:
        payload["durationSeconds"] = round(time.time() - started, 2)
    if ok:
        payload["data"] = data
    else:
        payload["error"] = error or "Unknown error"
        if trace:
            payload["trace"] = trace
    target = output_dir / "result.json"
    tmp = output_dir / "result.json.tmp"
    tmp.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")
    os.replace(tmp, target)
    return target


def write_done(output_dir: Path) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    (output_dir / "done").write_text("done", encoding="utf-8")


class JobLog:
    """Appends timestamped lines to log.txt (stdout is not visible via the Store launcher)."""

    def __init__(self, output_dir: Path) -> None:
        output_dir.mkdir(parents=True, exist_ok=True)
        self.path = output_dir / "log.txt"
        self._file = self.path.open("a", encoding="utf-8")

    def __call__(self, message: str) -> None:
        stamp = time.strftime("%H:%M:%S")
        self._file.write(f"[{stamp}] {message}\n")
        self._file.flush()

    def close(self) -> None:
        self._file.close()
