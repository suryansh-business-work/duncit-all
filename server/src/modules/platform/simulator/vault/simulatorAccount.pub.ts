import { auditActorName } from '@utils/audit-actor';
import type { ISimulatorAccount } from './simulatorAccount.model';

const DAY_MS = 24 * 60 * 60 * 1000;
const SOON_DAYS = 7;

export type RotationStatus = 'NONE' | 'FRESH' | 'DUE_SOON' | 'OVERDUE';

/** How the account's password stands against its own rotation schedule. */
export function rotationStatus(doc: Pick<ISimulatorAccount, 'rotated_at' | 'rotate_every_days'>, now = Date.now()): RotationStatus {
  if (doc.rotate_every_days <= 0) return 'NONE';
  const days_left = (doc.rotated_at.getTime() - now) / DAY_MS + doc.rotate_every_days;
  if (days_left < 0) return 'OVERDUE';
  return days_left < SOON_DAYS ? 'DUE_SOON' : 'FRESH';
}

export const isExpired = (doc: Pick<ISimulatorAccount, 'expires_at'>, now = Date.now()): boolean => doc.expires_at !== null && doc.expires_at.getTime() <= now;

/** `demo.host@duncit.com` → `d•••@duncit.com`; `9876543210` → `•••10`. */
export function hintOf(identifier: string): string {
  const at = identifier.indexOf('@');
  if (at > 0) return `${identifier.slice(0, 1)}•••${identifier.slice(at)}`;
  return identifier ? `•••${identifier.slice(-2)}` : '';
}

const iso = (date: Date | null): string | null => date?.toISOString() ?? null;

/** Everything anybody is shown about an account. Sealed values are not selected, so they cannot be here. */
export async function toAccountPub(doc: ISimulatorAccount) {
  return {
    id: String(doc._id),
    label: doc.label,
    application_key: doc.application_key,
    environment: doc.environment,
    role_label: doc.role_label,
    expected_roles: [...doc.expected_roles],
    auth_type: doc.auth_type,
    identifier_hint: doc.identifier_hint,
    owner_id: doc.owner_id,
    owner_name: await auditActorName(doc.owner_id),
    authorized_user_ids: [...doc.authorized_user_ids],
    authorized_roles: [...doc.authorized_roles],
    allowed_operations: [...doc.allowed_operations],
    ai_allowed: doc.ai_allowed,
    status: doc.status,
    expired: isExpired(doc),
    expires_at: iso(doc.expires_at),
    rotated_at: doc.rotated_at.toISOString(),
    rotate_every_days: doc.rotate_every_days,
    rotation_status: rotationStatus(doc),
    last_used_at: iso(doc.last_used_at),
    last_success_at: iso(doc.last_success_at),
    last_failure_at: iso(doc.last_failure_at),
    last_failure_code: doc.last_failure_code,
    failures_in_a_row: doc.failures_in_a_row,
    revoked_at: iso(doc.revoked_at),
    revoke_reason: doc.revoke_reason,
    notes: doc.notes,
    updated_at: doc.updated_at.toISOString(),
  };
}

export type AccountPub = Awaited<ReturnType<typeof toAccountPub>>;
