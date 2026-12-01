import { describe, expect, it } from 'vitest';
import type { UserRow } from '../../pages/ask-duncit/shared/accessTypes';
import { buildAskDuncitUserAccessSchema, userAccessInput, userAccessValues } from './ask-duncit-user-access.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildAskDuncitUserAccessSchema(t as never);
const NOW = Date.parse('2026-12-01T10:00:00Z');

const asRole: UserRow = {
  id: 'r1',
  user_id: 'u1',
  user_name: 'Aarav',
  role_key: 'MEMBER',
  state: 'ROLE',
  access: 'ROLE',
  allowed_categories: null,
  approve_all_writes: null,
  messages_per_minute: null,
  messages_per_day: null,
  tokens_per_day: null,
  model: '',
  disabled_features: [],
  instructions: '',
  note: '',
  expires_at: null,
  customized: false,
  suspended_until: null,
  messages: 0,
  violations: 0,
  last_used_at: null,
};
const values = userAccessValues(asRole, NOW);
const issues = (over: Record<string, unknown>) => {
  const result = schema.safeParse({ ...values, ...over });
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('one person’s access, as the form shows it', () => {
  it('is blank where their role decides, and goes back as null', () => {
    expect(values).toMatchObject({ area_mode: 'ROLE', approval: 'ROLE', messages_per_day: '', model: '' });
    expect(issues({})).toEqual([]);
    expect(userAccessInput(values)).toMatchObject({ access: 'ROLE', allowed_categories: null, approve_all_writes: null, messages_per_day: null, tokens_per_day: null, expires_at: null });
  });

  it('keeps every override through the form and back', () => {
    const row: UserRow = { ...asRole, access: 'READ_ONLY', allowed_categories: ['pods'], approve_all_writes: false, messages_per_day: 5, tokens_per_day: 2000, messages_per_minute: 2, disabled_features: ['voice'], expires_at: '2026-12-09T00:00:00.000Z', note: 'n', instructions: 'i', model: 'gpt-6-luna' };
    expect(userAccessInput(userAccessValues(row, NOW))).toEqual({
      access: 'READ_ONLY',
      allowed_categories: ['pods'],
      approve_all_writes: false,
      messages_per_minute: 2,
      messages_per_day: 5,
      tokens_per_day: 2000,
      model: 'gpt-6-luna',
      disabled_features: ['voice'],
      instructions: 'i',
      note: 'n',
      expires_at: '2026-12-09T00:00:00.000Z',
    });
    expect(userAccessInput(userAccessValues({ ...row, approve_all_writes: true }, NOW)).approve_all_writes).toBe(true);
  });

  it('does not offer again an end that has passed', () => {
    expect(userAccessValues({ ...asRole, expires_at: '2026-11-01T00:00:00Z' }, NOW).expires_at).toBeNull();
  });

  it('drops areas picked before choosing the role’s again', () => {
    expect(userAccessInput({ ...values, area_mode: 'ROLE', allowed_categories: ['pods'] }).allowed_categories).toBeNull();
  });
});

describe('one person’s access, validated', () => {
  it('holds the limits to the server’s bounds, and lets them be blank', () => {
    expect(issues({ messages_per_minute: '121' })).toEqual(['messages_per_minute: ai.askDuncit.validation.max:{"max":120}']);
    expect(issues({ messages_per_day: '0' })).toEqual(['messages_per_day: ai.askDuncit.validation.min:{"min":1}']);
    expect(issues({ tokens_per_day: '1.5' })).toEqual(expect.arrayContaining(['tokens_per_day: ai.askDuncit.validation.whole']));
    expect(issues({ messages_per_day: ' ' })).toEqual([]);
  });

  it('asks for an area when the role’s are not used', () => {
    expect(issues({ area_mode: 'CUSTOM' })).toEqual(['allowed_categories: ai.askDuncit.validation.areasRequired']);
    expect(issues({ area_mode: 'CUSTOM', allowed_categories: ['*'] })).toEqual([]);
  });

  it('refuses an end in the past and text past its limit', () => {
    expect(issues({ expires_at: new Date(Date.now() - 1000) })).toEqual(['expires_at: ai.askDuncit.validation.future']);
    expect(issues({ expires_at: new Date(Date.now() + 60_000) })).toEqual([]);
    expect(issues({ instructions: 'x'.repeat(2001) })).toEqual(['instructions: ai.askDuncit.validation.userInstructionsMax']);
    expect(issues({ note: 'x'.repeat(501) })).toEqual(['note: ai.askDuncit.validation.userNoteMax']);
  });
});
