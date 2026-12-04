import { clickstreamEnvironment } from '../clickstream.features';
import {
  ClickstreamAuditModel,
  type ClickstreamActorKind,
  type ClickstreamAuditCategory,
  type ClickstreamAuditOutcome,
} from './clickstreamAudit.model';

export interface AuditActorRef {
  id: string;
  kind: ClickstreamActorKind;
}

export interface AuditEntry {
  category: ClickstreamAuditCategory;
  action: string;
  actor: AuditActorRef;
  outcome?: ClickstreamAuditOutcome;
  reason?: string;
  scope?: Record<string, unknown>;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  message?: string;
}

export const SYSTEM_ACTOR: AuditActorRef = { id: 'system', kind: 'SYSTEM' };

/**
 * Writes one audit row. It is awaited by the caller on purpose: a change whose
 * record cannot be written does not go ahead silently — the error reaches the
 * person, who can try again.
 */
export async function recordClickstreamAudit(entry: AuditEntry): Promise<void> {
  await ClickstreamAuditModel.create({
    category: entry.category,
    action: entry.action,
    outcome: entry.outcome ?? 'OK',
    actor_id: entry.actor.id,
    actor_kind: entry.actor.kind,
    reason: (entry.reason ?? '').slice(0, 500),
    scope: entry.scope ?? {},
    before: entry.before ?? null,
    after: entry.after ?? null,
    message: (entry.message ?? '').slice(0, 1000),
    environment: clickstreamEnvironment(),
  });
}
