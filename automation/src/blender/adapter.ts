/**
 * Blender access from Node. Two implementations:
 *  - CliBlenderAdapter: headless Blender via the file job protocol (assets/.work/jobs/<id>/).
 *  - UnavailableBlenderAdapter: returned when no Blender executable is found; every call fails loudly.
 * The Blender MCP channel is agent-side only (interactive GUI) and has no Node adapter.
 */

export type BlenderCommand =
  | 'probe'
  | 'build-scene'
  | 'inspect-scene'
  | 'validate-scene'
  | 'export-glb'
  | 'render'
  | 'bake'
  | 'flythrough';

export interface BlenderStatus {
  available: boolean;
  executable: string | null;
  /** How the executable was found: env (BLENDER_EXECUTABLE), store-alias, path, or none. */
  source: 'env' | 'store-alias' | 'path' | 'none';
  version: string | null;
  cycles: boolean | null;
  reason?: string;
}

export interface JobResult<T = unknown> {
  ok: boolean;
  jobId: string;
  /** Repo-relative job directory. */
  jobDir: string;
  data?: T;
  error?: string;
  durationSeconds?: number;
  log: string;
}

export interface EnvSelection {
  /** Environment ids, or "all". */
  envIds: string[] | 'all';
}

export interface RenderOptions extends EnvSelection {
  presets?: string[] | 'all';
  samples?: number;
  resolution?: [number, number];
  camera?: string;
  autoExposure?: boolean;
  /** 'cycles' (default): path-traced; 'eevee': GPU with the baked lightmaps. */
  engine?: 'eevee' | 'cycles';
  /** Cycles device (default cpu); gpu picks OptiX, CUDA or HIP. */
  device?: 'cpu' | 'gpu' | 'both';
}

export interface BakeOptions extends EnvSelection {
  /** Lightmap presets (default day and night). */
  presets?: Array<'day' | 'night'>;
  /** Only these LYR_ layers (default: every layer with bakeable meshes). */
  layers?: string[];
  samples?: number;
  /** Cycles device (default cpu); gpu picks OptiX, CUDA or HIP. */
  device?: 'cpu' | 'gpu' | 'both';
  /** Lightmap size for small layers / for floor, walls, structure and ceiling. */
  resolution?: number;
  largeResolution?: number;
  /** Reuse finished layers from assets/.work/bake (default true). */
  resume?: boolean;
  /** Re-bake these presets even when cached (e.g. ["day"] after a lighting fix). */
  force?: Array<'day' | 'night'>;
}

export interface FlythroughOptions extends EnvSelection {
  seconds?: number;
  fps?: number;
  samples?: number;
  /** Also try this many samples on frame 0 and use it if indistinguishable (0 disables). */
  trySamples?: number;
}

export interface BlenderAdapter {
  readonly kind: 'cli' | 'unavailable';
  status(): Promise<BlenderStatus>;
  buildScene(options: EnvSelection): Promise<JobResult>;
  inspectScene(options: EnvSelection): Promise<JobResult>;
  validateScene(
    options: EnvSelection & { maxTriangles?: Record<string, number> },
  ): Promise<JobResult>;
  exportGlb(options: EnvSelection): Promise<JobResult>;
  render(options: RenderOptions): Promise<JobResult>;
  /** Cycles lightmap bake (writes studio.blend; takes the write lock). */
  bake(options: BakeOptions): Promise<JobResult>;
  /** EEVEE fly-through loop encoded to WebM (VP9) and MP4 (H.264). */
  flythrough(options: FlythroughOptions): Promise<JobResult>;
}

export class BlenderUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BlenderUnavailableError';
  }
}

export class BlenderJobError extends Error {
  readonly result: JobResult;
  constructor(message: string, result: JobResult) {
    super(message);
    this.name = 'BlenderJobError';
    this.result = result;
  }
}
