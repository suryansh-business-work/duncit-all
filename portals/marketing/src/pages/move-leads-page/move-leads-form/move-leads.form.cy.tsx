import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { blankMoveLeadsValues, moveLeadsSchema, toMoveInput } from './move-leads.form';

const translator = () => renderHook(() => useTranslation()).result.current.t;
const messages = (result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }) =>
  result.success ? [] : (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`);

describe('move leads form', () => {
  it('starts on venue leads with no target and no reason', () => {
    expect(blankMoveLeadsValues()).toEqual({ from: 'VENUE_LEAD', to: '', reason: '' });
  });

  it('takes any two different lead types and a short reason', () => {
    const schema = moveLeadsSchema(translator());
    expect(schema.safeParse({ from: 'VENUE_LEAD', to: 'HOST_LEAD', reason: '' }).success).toBe(true);
    expect(schema.safeParse({ from: 'CREATOR_LEAD', to: 'COMMUNITY_LEAD', reason: 'r'.repeat(300) }).success).toBe(true);
  });

  it('asks for a target type, a different one, and a reason under 300 characters', () => {
    const schema = moveLeadsSchema(translator());
    expect(messages(schema.safeParse({ from: 'VENUE_LEAD', to: '', reason: '' }))).toEqual(['to: Pick the lead type to move them to.']);
    expect(messages(schema.safeParse({ from: 'HOST_LEAD', to: 'HOST_LEAD', reason: '' }))).toEqual(['to: Pick a different lead type from the one they are now.']);
    expect(messages(schema.safeParse({ from: 'HOST_LEAD', to: 'VENUE_LEAD', reason: 'r'.repeat(301) }))).toEqual(['reason: Keep the reason under 300 characters.']);
    expect(schema.safeParse({ from: 'SHOP_LEAD', to: 'VENUE_LEAD', reason: '' }).success).toBe(false);
  });

  it('works without a translator, on the shipped copy', () => {
    expect(messages(moveLeadsSchema().safeParse({ from: 'HOST_LEAD', to: 'HOST_LEAD', reason: '' }))).toHaveLength(1);
  });

  it('builds the mutation input for the ticked leads, a blank reason sent as none', () => {
    expect(toMoveInput({ from: 'VENUE_LEAD', to: 'HOST_LEAD', reason: '  ' }, ['a', 'b'])).toEqual({ from: 'VENUE_LEAD', to: 'HOST_LEAD', lead_ids: ['a', 'b'], reason: null });
    expect(toMoveInput({ from: 'HOST_LEAD', to: 'ECOMM_LEAD', reason: ' Sells online ' }, ['c'])).toEqual({ from: 'HOST_LEAD', to: 'ECOMM_LEAD', lead_ids: ['c'], reason: 'Sells online' });
  });
});
