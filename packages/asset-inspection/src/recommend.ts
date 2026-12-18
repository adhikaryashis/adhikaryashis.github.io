import type { BudgetCheck, Severity } from '@studio/asset-schema';
import type { Inspection } from './inspect.ts';

export interface Recommendation {
  severity: Severity;
  message: string;
}

const BUDGET_ADVICE: Record<string, string> = {
  fileBytes: 'compress geometry (Draco/meshopt) and textures (KTX2), or drop unused data',
  triangles: 'decimate dense meshes or add LODs',
  drawCalls: 'merge static meshes that share a material, or instance repeated furniture',
  materials: 'merge similar materials or use a texture atlas',
  maxTextureDimension: 'downscale the largest textures for this tier',
  estimatedTextureBytes: 'downscale textures or convert them to KTX2 (ETC1S/UASTC)',
};

function formatValue(check: BudgetCheck): string {
  return `${check.value.toLocaleString('en-US')} ${check.unit} (limit ${check.limit.toLocaleString('en-US')})`;
}

function list(names: string[], max = 5): string {
  const shown = names.slice(0, max).join(', ');
  return names.length > max ? `${shown} and ${names.length - max} more` : shown;
}

/** Actionable recommendations, errors first, derived from an inspection and its budget checks. */
export function recommend(inspection: Inspection, checks: BudgetCheck[]): Recommendation[] {
  const out: Recommendation[] = [];

  for (const check of checks) {
    if (check.status === 'ok') continue;
    const advice = BUDGET_ADVICE[check.metric] ?? 'reduce it';
    out.push(
      check.status === 'fail'
        ? {
            severity: 'error',
            message: `Over budget: ${check.metric} is ${formatValue(check)} — ${advice}.`,
          }
        : {
            severity: 'warning',
            message: `Near budget: ${check.metric} is ${formatValue(check)} — ${advice}.`,
          },
    );
  }

  for (const material of inspection.materials.items) {
    if (material.missingTextures.length > 0) {
      out.push({
        severity: 'error',
        message: `Material ${material.name} references texture(s) with no image data: ${list(material.missingTextures)}. Re-export with embedded images.`,
      });
    }
  }

  if (inspection.materials.unsupportedFeatures.length > 0) {
    out.push({
      severity: 'error',
      message: `Extensions not supported by the three.js runtime: ${list(inspection.materials.unsupportedFeatures)}. Remove them or convert to a supported equivalent.`,
    });
  }

  const withImages = inspection.textures.items.filter((t) => t.bytes > 0);
  const nonPowerOfTwo = withImages
    .filter((t) => !t.powerOfTwo && t.width > 0 && t.height > 0)
    .map((t) => t.name);
  if (nonPowerOfTwo.length > 0) {
    out.push({
      severity: 'warning',
      message: `Non-power-of-two textures (mipmapping and KTX2 work best at 2^n): ${list(nonPowerOfTwo)}.`,
    });
  }

  if (inspection.lods.missingLevels.length > 0) {
    out.push({
      severity: 'warning',
      message: `LOD set is incomplete: missing level(s) ${inspection.lods.missingLevels.join(', ')}.`,
    });
  }

  if (inspection.geometry.cameras.length === 0) {
    out.push({
      severity: 'warning',
      message: 'No CAM_ camera nodes: the viewer will fall back to a default view.',
    });
  }

  const notKtx2 = withImages.filter((t) => !t.compression.startsWith('ktx2')).map((t) => t.name);
  if (notKtx2.length > 0) {
    out.push({
      severity: 'info',
      message: `Convert ${notKtx2.length} texture(s) to KTX2 (ETC1S for colour, UASTC for normal maps) to cut GPU memory: ${list(notKtx2)}.`,
    });
  }

  const unused = inspection.materials.items
    .filter((m) => m.usedByPrimitives === 0)
    .map((m) => m.name);
  if (unused.length > 0) {
    out.push({ severity: 'info', message: `Unused materials can be pruned: ${list(unused)}.` });
  }

  const order: Record<Severity, number> = { error: 0, warning: 1, info: 2 };
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}
