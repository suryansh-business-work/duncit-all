import type { UnavailableReason } from '../askDuncit.constants';
import type { AskDuncitFeatures, AskDuncitRolePolicy } from '../settings/askDuncitSettings.types';
import type { AskDuncitUserOverrides, IAskDuncitUser } from './askDuncitUser.model';

/**
 * How one person's overrides change their role's policy. Pure: the caller reads
 * the row. Everything here is the POLICY layer only — the MCP console rules and
 * each resolver's own RBAC still decide every single call.
 */

export type UserAccess = AskDuncitUserOverrides & Pick<IAskDuncitUser, 'suspended_until' | 'suspended_reason'>;

export const NO_OVERRIDES: UserAccess = {
  access: 'ROLE',
  allowed_categories: null,
  allowed_tools: [],
  blocked_tools: [],
  approval_tools: [],
  approve_all_writes: null,
  messages_per_minute: null,
  messages_per_day: null,
  tokens_per_day: null,
  model: '',
  disabled_features: [],
  instructions: '',
  note: '',
  expires_at: null,
  suspended_until: null,
  suspended_reason: '',
};

/** The overrides in force now: an expired set is as if it was never made. A suspension has its own clock. */
export function activeAccess(row: UserAccess | null | undefined, now = new Date()): UserAccess {
  if (!row) return NO_OVERRIDES;
  const suspension = { suspended_until: row.suspended_until ?? null, suspended_reason: row.suspended_reason ?? '' };
  if (row.expires_at && row.expires_at.getTime() <= now.getTime()) return { ...NO_OVERRIDES, ...suspension };
  return { ...NO_OVERRIDES, ...row };
}

/** Why this person cannot use the assistant, or null. */
export function userUnavailableReason(access: UserAccess, now = new Date()): UnavailableReason | null {
  if (access.access === 'BLOCKED') return 'USER_BLOCKED';
  if (access.suspended_until && access.suspended_until.getTime() > now.getTime()) return 'USER_SUSPENDED';
  return null;
}

const union = (a: readonly string[], b: readonly string[]): string[] => [...new Set([...a, ...b])];

/** The role policy as it applies to this person. */
export function policyForUser(role: AskDuncitRolePolicy, access: UserAccess): AskDuncitRolePolicy {
  const ownInstructions = access.instructions.trim();
  // A tool named for this person wins over the same tool named for the role.
  const allowed = union(role.allowed_tools.filter((name) => !access.blocked_tools.includes(name)), access.allowed_tools);
  const blocked = union(role.blocked_tools.filter((name) => !access.allowed_tools.includes(name)), access.blocked_tools);
  return {
    ...role,
    allow_write: access.access === 'READ_ONLY' ? false : role.allow_write,
    allowed_categories: access.allowed_categories ?? role.allowed_categories,
    allowed_tools: allowed,
    blocked_tools: blocked,
    approval_tools: union(role.approval_tools, access.approval_tools),
    approve_all_writes: access.approve_all_writes ?? role.approve_all_writes,
    messages_per_minute: access.messages_per_minute ?? role.messages_per_minute,
    messages_per_day: access.messages_per_day ?? role.messages_per_day,
    tokens_per_day: access.tokens_per_day ?? role.tokens_per_day,
    model: access.model || role.model,
    instructions: [role.instructions.trim(), ownInstructions].filter(Boolean).join('\n'),
  };
}

/** The feature switches as they apply to this person — an override only ever switches one off. */
export function featuresForUser(features: AskDuncitFeatures, access: UserAccess): AskDuncitFeatures {
  if (!access.disabled_features.length) return features;
  const off = new Set<string>(access.disabled_features);
  return Object.fromEntries(Object.entries(features).map(([key, on]) => [key, on && !off.has(key)])) as unknown as AskDuncitFeatures;
}
