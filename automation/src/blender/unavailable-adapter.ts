import type { BlenderAdapter, BlenderStatus, JobResult } from './adapter.ts';
import { BlenderUnavailableError } from './adapter.ts';

/** Used when no Blender executable is found: every operation fails with an actionable message. */
export class UnavailableBlenderAdapter implements BlenderAdapter {
  readonly kind = 'unavailable' as const;
  private readonly reason: string;

  constructor(
    reason = 'Blender was not found. Set BLENDER_EXECUTABLE in .env.local or install Blender, then run npm run blender:doctor.',
  ) {
    this.reason = reason;
  }

  status(): Promise<BlenderStatus> {
    return Promise.resolve({
      available: false,
      executable: null,
      source: 'none',
      version: null,
      cycles: null,
      reason: this.reason,
    });
  }

  private fail(): Promise<JobResult> {
    return Promise.reject(new BlenderUnavailableError(this.reason));
  }

  buildScene(): Promise<JobResult> {
    return this.fail();
  }
  inspectScene(): Promise<JobResult> {
    return this.fail();
  }
  validateScene(): Promise<JobResult> {
    return this.fail();
  }
  exportGlb(): Promise<JobResult> {
    return this.fail();
  }
  render(): Promise<JobResult> {
    return this.fail();
  }
  bake(): Promise<JobResult> {
    return this.fail();
  }
  flythrough(): Promise<JobResult> {
    return this.fail();
  }
}
