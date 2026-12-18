"""Blender entry point for every automation job.

    blender -b --factory-startup --python automation/blender/run.py -- --job <job.json>

Writes result.json, log.txt and a ``done`` sentinel into the job's outputDir and
exits non-zero on failure. Never prints secrets; never touches files outside the
repository (paths are resolved through Job.repo_path).
"""

import os
import sys
import time
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from studio_bpy.job import JobError, JobLog, load_job, parse_cli_args, write_done, write_result  # noqa: E402


def main() -> int:
    started = time.time()
    try:
        job = load_job(parse_cli_args(sys.argv))
    except JobError as error:
        sys.stderr.write(f"studio_bpy: {error}\n")
        return 2

    log = JobLog(job.output_dir)
    log(f"job {job.job_id}: {job.command}")
    try:
        from studio_bpy.commands import dispatch

        data = dispatch(job, log)
        write_result(job.output_dir, ok=True, data=data, started=started)
        log("completed")
        return 0
    except Exception as error:  # noqa: BLE001 — every failure must be reported through result.json
        trace = traceback.format_exc()
        log(f"FAILED: {error}\n{trace}")
        write_result(job.output_dir, ok=False, error=str(error), trace=trace, started=started)
        return 1
    finally:
        log.close()
        write_done(job.output_dir)


if __name__ == "__main__":
    sys.exit(main())
