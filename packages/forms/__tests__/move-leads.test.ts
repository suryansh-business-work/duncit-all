import { describe, expect, it } from 'vitest';
import { MOVE_LEADS_LIMITS, makeMoveLeadsSchema, moveLeadsDefaults, toMoveLeadsInput } from '../src/schemas';

/** Move leads: the key and its vars are echoed, so each assertion names the message shown. */
const schema = makeMoveLeadsSchema((key, options) => (options?.vars ? `${key}(${Object.values(options.vars).join('-')})` : key));
const issues = (values: Record<string, unknown>) => {
  const result = schema.safeParse({ ...moveLeadsDefaults, ...values });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('makeMoveLeadsSchema', () => {
  it('starts on venue leads with no target and no reason', () => {
    expect(moveLeadsDefaults).toEqual({ from: 'VENUE_LEAD', to: '', reason: '' });
  });

  it('takes any two different lead types, with a reason up to the limit or none', () => {
    expect(issues({ to: 'HOST_LEAD' })).toEqual([]);
    expect(issues({ from: 'CREATOR_LEAD', to: 'COMMUNITY_LEAD', reason: 'r'.repeat(MOVE_LEADS_LIMITS.reason) })).toEqual([]);
  });

  it('asks for a target, and for a different one', () => {
    expect(issues({ to: '' })).toEqual(['to:crm.moveLeads.toRequired']);
    expect(issues({ from: 'HOST_LEAD', to: 'HOST_LEAD' })).toEqual(['to:crm.moveLeads.sameType']);
  });

  it('refuses a lead type it does not know', () => {
    expect(issues({ from: 'SHOP_LEAD', to: 'HOST_LEAD' })).toHaveLength(1);
    expect(issues({ to: 'SHOP_LEAD' })).toEqual(['to:crm.moveLeads.toRequired']);
  });

  it('keeps the reason under the limit, spaces around it not counted', () => {
    expect(issues({ to: 'HOST_LEAD', reason: 'r'.repeat(MOVE_LEADS_LIMITS.reason + 1) })).toEqual(['reason:crm.moveLeads.reasonTooLong(300)']);
    expect(issues({ to: 'HOST_LEAD', reason: ` ${'r'.repeat(MOVE_LEADS_LIMITS.reason)} ` })).toEqual([]);
  });
});

describe('toMoveLeadsInput', () => {
  it('sends the ticked leads and a trimmed reason, a blank one as none', () => {
    expect(toMoveLeadsInput({ from: 'VENUE_LEAD', to: 'HOST_LEAD', reason: '  ' }, ['a', 'b'])).toEqual({
      from: 'VENUE_LEAD',
      to: 'HOST_LEAD',
      lead_ids: ['a', 'b'],
      reason: null,
    });
    expect(toMoveLeadsInput({ from: 'HOST_LEAD', to: 'ECOMM_LEAD', reason: ' Sells online ' }, ['c']).reason).toBe('Sells online');
  });
});
