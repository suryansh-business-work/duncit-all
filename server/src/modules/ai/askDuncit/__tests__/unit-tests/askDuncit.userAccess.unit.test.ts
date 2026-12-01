/**
 * One person's access on top of their role: what an override widens, what it
 * narrows, that an ended one counts for nothing, and how a question's outcome
 * is told apart in the log.
 */
import { OUTCOME_FILTER, outcomeOf, TURN_OUTCOMES } from '../../admin/askDuncit.turnLog';
import { stateOf } from '../../admin/askDuncit.usersAdmin';
import { DEFAULT_FEATURES, defaultRolePolicy } from '../../settings/askDuncitSettings.defaults';
import { unavailableReason } from '../../turn/askDuncit.context';
import type { AskDuncitSettingsValue } from '../../settings/askDuncitSettings.types';
import type { IAskDuncitUser } from '../../users/askDuncitUser.model';
import { activeAccess, featuresForUser, NO_OVERRIDES, policyForUser, userUnavailableReason, type UserAccess } from '../../users/askDuncitUser.policy';

const NOW = new Date('2026-12-01T10:00:00Z');
const later = new Date('2026-12-02T10:00:00Z');
const earlier = new Date('2026-11-30T10:00:00Z');
const access = (over: Partial<UserAccess>): UserAccess => ({ ...NO_OVERRIDES, ...over });
const member = { ...defaultRolePolicy('MEMBER'), instructions: 'Role rule.', blocked_tools: ['a_tool'], allowed_tools: ['b_tool'] };

describe('activeAccess', () => {
  it('is the role alone for someone with no row', () => {
    expect(activeAccess(null, NOW)).toEqual(NO_OVERRIDES);
  });

  it('drops overrides that have ended, but never a pause, which has its own clock', () => {
    const ended = activeAccess(access({ access: 'BLOCKED', expires_at: earlier, suspended_until: later }), NOW);
    expect(ended.access).toBe('ROLE');
    expect(ended.suspended_until).toEqual(later);
  });

  it('keeps overrides still running, and fills what an old row does not have', () => {
    const row = { access: 'READ_ONLY', expires_at: later } as unknown as UserAccess;
    expect(activeAccess(row, NOW)).toMatchObject({ access: 'READ_ONLY', allowed_tools: [], instructions: '' });
  });
});

describe('userUnavailableReason', () => {
  it('refuses a blocked person, and a paused one until the pause ends', () => {
    expect(userUnavailableReason(access({ access: 'BLOCKED' }), NOW)).toBe('USER_BLOCKED');
    expect(userUnavailableReason(access({ suspended_until: later }), NOW)).toBe('USER_SUSPENDED');
    expect(userUnavailableReason(access({ suspended_until: earlier }), NOW)).toBeNull();
  });

  it('comes after the kill switches and the role’s own switch', () => {
    const settings = { kill_switch: false, enabled: true } as AskDuncitSettingsValue;
    const blocked = access({ access: 'BLOCKED' });
    expect(unavailableReason(settings, member, true, blocked)).toBe('USER_BLOCKED');
    expect(unavailableReason({ ...settings, kill_switch: true }, member, true, blocked)).toBe('KILL_SWITCH');
    expect(unavailableReason(settings, { ...member, enabled: false }, true, blocked)).toBe('ROLE_DISABLED');
    expect(unavailableReason(settings, member, false, blocked)).toBe('DISABLED');
    expect(unavailableReason(settings, member, true)).toBeNull();
  });
});

describe('policyForUser', () => {
  it('changes nothing without overrides', () => {
    expect(policyForUser(member, NO_OVERRIDES)).toEqual(member);
  });

  it('makes a read-only person read-only, whatever the role allows', () => {
    expect(policyForUser(member, access({ access: 'READ_ONLY' })).allow_write).toBe(false);
  });

  it('lets a tool set for the person win over the same tool set for the role, both ways', () => {
    const policy = policyForUser(member, access({ allowed_tools: ['a_tool'], blocked_tools: ['b_tool'] }));
    expect(policy.allowed_tools).toEqual(['a_tool']);
    expect(policy.blocked_tools).toEqual(['b_tool']);
  });

  it('replaces the areas, limits and model only where they are set', () => {
    const policy = policyForUser(member, access({ allowed_categories: ['support'], messages_per_day: 5, approve_all_writes: false, model: 'gpt-6-luna' }));
    expect(policy).toMatchObject({ allowed_categories: ['support'], messages_per_day: 5, approve_all_writes: false, model: 'gpt-6-luna' });
    expect(policy.messages_per_minute).toBe(member.messages_per_minute);
    expect(policy.tokens_per_day).toBe(member.tokens_per_day);
  });

  it('adds the person’s instructions after the role’s, and their approvals to the role’s', () => {
    const policy = policyForUser({ ...member, approval_tools: ['x'] }, access({ instructions: ' Speak Hindi. ', approval_tools: ['y'] }));
    expect(policy.instructions).toBe('Role rule.\nSpeak Hindi.');
    expect(policy.approval_tools).toEqual(['x', 'y']);
  });
});

describe('featuresForUser', () => {
  it('switches a feature off for the person and never on', () => {
    const features = featuresForUser({ ...DEFAULT_FEATURES, uploads: false }, access({ disabled_features: ['voice', 'uploads'] }));
    expect(features).toMatchObject({ voice: false, uploads: false, memory: true });
    expect(featuresForUser(DEFAULT_FEATURES, NO_OVERRIDES)).toBe(DEFAULT_FEATURES);
  });
});

describe('stateOf', () => {
  const row = (over: Partial<IAskDuncitUser>) => ({ ...NO_OVERRIDES, customized: false, ...over }) as IAskDuncitUser;

  it.each([
    ['ROLE', {}],
    ['CUSTOM', { customized: true, messages_per_day: 3 }],
    ['READ_ONLY', { customized: true, access: 'READ_ONLY' as const }],
    ['BLOCKED', { customized: true, access: 'BLOCKED' as const }],
    ['SUSPENDED', { suspended_until: later }],
    ['ROLE', { customized: true, access: 'BLOCKED' as const, expires_at: earlier }],
  ])('is %s', (state, over) => {
    expect(stateOf(row(over), NOW)).toBe(state);
  });
});

describe('outcomeOf', () => {
  const message = { status: 'COMPLETE' as const, error_code: '', out_of_context: false, low_confidence: false, resolved: true };

  it.each([
    ['ANSWERED', {}],
    ['ANSWERED', { resolved: null }],
    ['UNRESOLVED', { resolved: false }],
    ['LOW_CONFIDENCE', { low_confidence: true, resolved: false }],
    ['OUT_OF_CONTEXT', { out_of_context: true }],
    ['BLOCKED', { error_code: 'INJECTION_BLOCKED' }],
    ['FAILED', { status: 'FAILED' as const, error_code: 'NETWORK' }],
    ['STOPPED', { status: 'STOPPED' as const }],
    ['RUNNING', { status: 'STREAMING' as const }],
  ])('is %s', (outcome, over) => {
    expect(outcomeOf({ ...message, ...over })).toBe(outcome);
  });

  it('can be asked of the database for every outcome', () => {
    expect(Object.keys(OUTCOME_FILTER).sort()).toEqual([...TURN_OUTCOMES].sort());
  });
});
