import {
  PENDING_APPROVAL,
  assetRecordSchema,
  type AssetRecord,
  type AssetState,
  type FileRecord,
  type ValidationSummary,
} from './asset-record.ts';

/**
 * Asset lifecycle state machine.
 *
 *   source → exported → optimized → validated → approved → published
 *                 ↑           ↑           │  ↘ needs-changes ─┘ (re-export / re-optimize)
 *   any pre-published state → rejected
 *
 * Invariants:
 *  - Any change to the optimized file (checksum) invalidates validation and approvals.
 *  - Approval requires a passing validation of the CURRENT checksum and a human reviewer.
 *  - "approved" requires BOTH technical and visual approval of the current checksum.
 *  - Publishing requires state "approved" with current approvals. Published records are immutable.
 */

export class LifecycleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LifecycleError';
  }
}

interface EventBase {
  actor: string;
  at: string;
  notes?: string;
}

export type LifecycleEvent =
  | (EventBase & { type: 'export'; file: FileRecord })
  | (EventBase & {
      type: 'optimize';
      high: FileRecord;
      mobile: FileRecord;
      light?: FileRecord | null;
      ultra?: FileRecord | null;
      ktx2: boolean;
      geometryCompression: 'meshopt' | 'draco' | 'none';
    })
  | (EventBase & { type: 'validate'; summary: ValidationSummary })
  | (EventBase & {
      type: 'approve';
      scope: 'technical' | 'visual' | 'both';
      /** Checksum the reviewer looked at — must equal the current optimized checksum. */
      checksum: string;
      /** Visual approval needs at least one screenshot/poster reference that was reviewed. */
      evidence?: string[];
    })
  | (EventBase & { type: 'request-changes' })
  | (EventBase & { type: 'reject' })
  | (EventBase & { type: 'publish'; publicDir: string });

const NON_HUMAN_ACTOR = /^(automation|agent|claude|ci|bot|github-actions|system)\b/i;

export function isHumanReviewer(actor: string): boolean {
  return actor.trim().length > 1 && !NON_HUMAN_ACTOR.test(actor.trim());
}

/**
 * The owner delegated approval and publishing of the gallery environments to the agent on
 * 2026-12-17. Agent approvals must carry exactly this actor string — never a human name.
 */
export const DELEGATED_AGENT_ACTOR =
  'Claude (agent), approval delegated by the owner on 2026-12-17';

/** A named human reviewer, or the agent acting under the owner's recorded delegation. */
export function isAllowedApprover(actor: string): boolean {
  return isHumanReviewer(actor) || actor === DELEGATED_AGENT_ACTOR;
}

function currentChecksum(record: AssetRecord): string | null {
  return record.optimized?.high.sha256 ?? null;
}

/** True when the validation and both approvals refer to the current optimized file. */
export function approvalsAreCurrent(record: AssetRecord): boolean {
  const checksum = currentChecksum(record);
  if (!checksum) return false;
  const { technical, visual } = record.approvals;
  return (
    record.validation?.checksum === checksum &&
    record.validation.status !== 'failed' &&
    technical.status === 'approved' &&
    visual.status === 'approved' &&
    technical.checksum === checksum &&
    visual.checksum === checksum
  );
}

export interface PublishReadiness {
  ok: boolean;
  reasons: string[];
}

export function publishReadiness(record: AssetRecord): PublishReadiness {
  const reasons: string[] = [];
  if (record.state === 'published')
    reasons.push('This version is already published (published versions are immutable).');
  if (record.state !== 'approved' && record.state !== 'published')
    reasons.push(`State is "${record.state}", not "approved".`);
  if (!record.optimized) reasons.push('No optimized files.');
  if (!record.validation) reasons.push('Not validated.');
  else if (record.validation.status === 'failed') reasons.push('Validation failed.');
  if (record.approvals.technical.status !== 'approved') reasons.push('Technical approval missing.');
  if (record.approvals.visual.status !== 'approved') reasons.push('Visual approval missing.');
  if (record.optimized && !approvalsAreCurrent(record))
    reasons.push('Approvals do not match the current optimized file checksum.');
  return { ok: reasons.length === 0, reasons };
}

function withHistory(
  record: AssetRecord,
  next: AssetRecord,
  event: LifecycleEvent,
  checksum: string | null,
): AssetRecord {
  return assetRecordSchema.parse({
    ...next,
    history: [
      ...record.history,
      {
        at: event.at,
        actor: event.actor,
        event: event.type === 'approve' ? `approve:${event.scope}` : event.type,
        from: record.state,
        to: next.state,
        notes: event.notes ?? '',
        checksum,
      },
    ],
  });
}

function assertState(record: AssetRecord, allowed: AssetState[], action: string): void {
  if (!allowed.includes(record.state)) {
    throw new LifecycleError(
      `Cannot ${action} from state "${record.state}" (allowed: ${allowed.join(', ')}).`,
    );
  }
}

const RESET_REVIEW = {
  validation: null,
  approvals: { technical: PENDING_APPROVAL, visual: PENDING_APPROVAL },
} as const;

/** Applies an event and returns a NEW record. Throws LifecycleError on illegal transitions. */
export function applyLifecycleEvent(record: AssetRecord, event: LifecycleEvent): AssetRecord {
  if (!event.actor.trim()) throw new LifecycleError('Every lifecycle event needs an actor.');

  switch (event.type) {
    case 'export': {
      assertState(
        record,
        ['source', 'exported', 'optimized', 'validated', 'approved', 'needs-changes'],
        'export',
      );
      const next: AssetRecord = {
        ...record,
        ...RESET_REVIEW,
        state: 'exported',
        exported: event.file,
        optimized: null,
      };
      return withHistory(record, next, event, event.file.sha256);
    }
    case 'optimize': {
      assertState(
        record,
        ['exported', 'optimized', 'validated', 'approved', 'needs-changes'],
        'optimize',
      );
      if (!record.exported) throw new LifecycleError('Cannot optimize before an export exists.');
      const next: AssetRecord = {
        ...record,
        ...RESET_REVIEW,
        state: 'optimized',
        optimized: {
          high: event.high,
          mobile: event.mobile,
          light: event.light ?? null,
          ultra: event.ultra ?? null,
          ktx2: event.ktx2,
          geometryCompression: event.geometryCompression,
        },
      };
      return withHistory(record, next, event, event.high.sha256);
    }
    case 'validate': {
      assertState(record, ['optimized', 'validated', 'approved', 'needs-changes'], 'validate');
      const checksum = currentChecksum(record);
      if (!checksum) throw new LifecycleError('Cannot validate before optimization.');
      if (event.summary.checksum !== checksum) {
        throw new LifecycleError('Validation report does not match the current optimized file.');
      }
      const changed = record.validation?.checksum !== checksum;
      const failed = event.summary.status === 'failed';
      const next: AssetRecord = {
        ...record,
        validation: event.summary,
        approvals: changed || failed ? RESET_REVIEW.approvals : record.approvals,
        state: failed
          ? 'needs-changes'
          : record.state === 'approved' && !changed
            ? 'approved'
            : 'validated',
      };
      return withHistory(record, next, event, checksum);
    }
    case 'approve': {
      assertState(record, ['validated', 'approved'], 'approve');
      if (!isAllowedApprover(event.actor)) {
        throw new LifecycleError(
          `Approvals must be recorded by a named human reviewer (or the owner-delegated agent), not "${event.actor}".`,
        );
      }
      const checksum = currentChecksum(record);
      if (!checksum || event.checksum !== checksum) {
        throw new LifecycleError(
          'The reviewed checksum does not match the current optimized file.',
        );
      }
      if (
        !record.validation ||
        record.validation.checksum !== checksum ||
        record.validation.status === 'failed'
      ) {
        throw new LifecycleError('Approval requires a passing validation of the current file.');
      }
      const needsVisual = event.scope === 'visual' || event.scope === 'both';
      if (needsVisual && !(event.evidence && event.evidence.length > 0)) {
        throw new LifecycleError(
          'Visual approval requires reviewed screenshots or posters as evidence.',
        );
      }
      const approval = {
        status: 'approved' as const,
        reviewer: event.actor,
        at: event.at,
        notes: event.notes ?? '',
        checksum,
      };
      const approvals = {
        technical: event.scope === 'visual' ? record.approvals.technical : approval,
        visual: needsVisual ? approval : record.approvals.visual,
      };
      const draft: AssetRecord = { ...record, approvals };
      const next: AssetRecord = {
        ...draft,
        state: approvalsAreCurrent(draft) ? 'approved' : 'validated',
      };
      return withHistory(record, next, event, checksum);
    }
    case 'request-changes': {
      assertState(record, ['validated', 'approved', 'optimized'], 'request changes');
      if (!event.notes?.trim())
        throw new LifecycleError('Requesting changes needs notes explaining what to change.');
      const next: AssetRecord = {
        ...record,
        approvals: RESET_REVIEW.approvals,
        state: 'needs-changes',
      };
      return withHistory(record, next, event, currentChecksum(record));
    }
    case 'reject': {
      if (record.state === 'published')
        throw new LifecycleError(
          'Published versions cannot be rejected; publish a new version instead.',
        );
      const next: AssetRecord = { ...record, state: 'rejected' };
      return withHistory(record, next, event, currentChecksum(record));
    }
    case 'publish': {
      const readiness = publishReadiness(record);
      if (!readiness.ok) throw new LifecycleError(`Cannot publish: ${readiness.reasons.join(' ')}`);
      const expectedDir = `/environments/${record.assetId}/${record.version}/`;
      if (event.publicDir !== expectedDir) {
        throw new LifecycleError(`Publish directory must be ${expectedDir}`);
      }
      const next: AssetRecord = {
        ...record,
        state: 'published',
        published: { version: record.version, at: event.at, publicDir: expectedDir },
      };
      return withHistory(record, next, event, currentChecksum(record));
    }
  }
}
