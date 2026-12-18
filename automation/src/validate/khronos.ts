import validator from 'gltf-validator';
import type { KhronosSummary } from './rules.ts';

interface ValidatorReport {
  issues: {
    numErrors: number;
    numWarnings: number;
    numInfos: number;
    numHints: number;
    messages: Array<{ code: string; message: string; severity: number; pointer?: string }>;
  };
}

/** Runs the Khronos glTF-Validator on a self-contained GLB (no external resources). */
export async function runKhronos(
  bytes: Uint8Array,
  ignoredIssues: string[] = [],
): Promise<KhronosSummary> {
  const report = (await validator.validateBytes(bytes, {
    maxIssues: 200,
    ignoredIssues,
    externalResourceFunction: (uri: string) =>
      Promise.reject(new Error(`External resource not allowed: ${uri}`)),
  })) as ValidatorReport;
  return {
    errors: report.issues.numErrors,
    warnings: report.issues.numWarnings,
    infos: report.issues.numInfos,
    hints: report.issues.numHints,
    messages: report.issues.messages.map((m) => ({
      code: m.code,
      message: m.message,
      severity: m.severity,
      ...(m.pointer ? { pointer: m.pointer } : {}),
    })),
  };
}
