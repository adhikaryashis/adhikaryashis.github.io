import { z } from 'zod';

/** kebab-case identifier: "living-pavilion", "golden-hour". */
export const idSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use kebab-case identifiers (a-z, 0-9, -)');

/** Semantic asset version, e.g. "1.0.0". Published folders are named after it. */
export const versionSchema = z
  .string()
  .regex(/^\d+\.\d+\.\d+$/, 'Use semantic versions like 1.0.0');

export const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use #rrggbb colours');

export const vec3Schema = z.tuple([z.number(), z.number(), z.number()]);
export type Vec3 = z.infer<typeof vec3Schema>;

export const sha256Schema = z.string().regex(/^[a-f0-9]{64}$/, 'Expected a SHA-256 hex digest');

export const isoDateSchema = z.string().datetime({ offset: true });

/**
 * Repository-relative POSIX path. Committed manifests and reports must never
 * contain absolute or machine-specific paths (the repository is public).
 */
export const repoPathSchema = z
  .string()
  .min(1)
  .refine((p) => !/^[a-zA-Z]:[\\/]/.test(p), 'Absolute Windows paths are not allowed')
  .refine((p) => !p.startsWith('/') && !p.startsWith('\\'), 'Absolute paths are not allowed')
  .refine((p) => !p.includes('\\'), 'Use forward slashes')
  .refine((p) => !p.split('/').includes('..'), 'Parent directory segments are not allowed');

/** Public URL path inside the website (root-relative, base path applied at runtime). */
export const publicPathSchema = z
  .string()
  .regex(
    /^\/[A-Za-z0-9._~\-/]+$/,
    'Expected a root-relative public path like /environments/x/1.0.0/high.glb',
  )
  .refine((p) => !p.split('/').includes('..'), 'Parent directory segments are not allowed');

export const qualityTierSchema = z.enum(['high', 'mobile']);
export type QualityTier = z.infer<typeof qualityTierSchema>;

/** Returns true for paths that would leak machine-specific information. */
export function isMachineSpecificPath(value: string): boolean {
  return (
    /^[a-zA-Z]:[\\/]/.test(value) ||
    /^\\\\/.test(value) ||
    /^\/(?:Users|home|mnt|var|tmp)\//.test(value) ||
    /\\Users\\|\/Users\//.test(value)
  );
}
