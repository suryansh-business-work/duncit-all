/**
 * A venue owner setting a staff screen's login — one rule for the Partners
 * console, mWeb and the native app, matching what the server accepts.
 */
import { describe, expect, it } from 'vitest';

import { KITCHEN_LOGIN_EMAIL_MAX, kitchenLoginDefaults, makeKitchenLoginSchema } from '../src/schemas';

const t = (key: string) => key;
const schema = makeKitchenLoginSchema(t);

const valid = { email: 'kitchen@cafe.in', new_password: 'tandoor-42', confirm_password: 'tandoor-42' };

const issuesFor = (values: Record<string, string>) => {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => [issue.path.join('.'), issue.message]);
};

/** Each box shows its first message — what a reader sees under it. */
const firstPerField = (values: Record<string, string>) => {
  const first: Record<string, string> = {};
  for (const [path, message] of issuesFor(values)) first[path] ??= message;
  return first;
};

describe('makeKitchenLoginSchema', () => {
  it('accepts an e-mail and a matching password, trimming the address', () => {
    expect(schema.parse({ ...valid, email: '  kitchen@cafe.in ' })).toEqual(valid);
  });

  it('starts empty and asks for every box of the empty form', () => {
    expect(kitchenLoginDefaults).toEqual({ email: '', new_password: '', confirm_password: '' });
    expect(firstPerField(kitchenLoginDefaults)).toEqual({
      email: 'venueFoodOwner.kitchen.emailRequired',
      new_password: 'mweb.auth.validation.passwordMin',
      confirm_password: 'mweb.auth.validation.passwordMin',
    });
  });

  it('refuses the addresses the server would refuse: no @, no domain dot, spaces', () => {
    for (const email of ['kitchen at cafe', 'kitchen@cafe', 'chef @cafe.in']) {
      expect(issuesFor({ ...valid, email })).toEqual([['email', 'venueFoodOwner.kitchen.emailInvalid']]);
    }
  });

  it('refuses an address longer than the server keeps', () => {
    const local = 'k'.repeat(KITCHEN_LOGIN_EMAIL_MAX);
    expect(firstPerField({ ...valid, email: `${local}@cafe.in` })).toEqual({ email: 'venueFoodOwner.kitchen.emailInvalid' });
  });

  it('holds the password policy: at least 8 and at most 100 characters', () => {
    const short = 'x'.repeat(7);
    expect(issuesFor({ ...valid, new_password: short, confirm_password: short })).toEqual([
      ['new_password', 'mweb.auth.validation.passwordMin'],
      ['confirm_password', 'mweb.auth.validation.passwordMin'],
    ]);
    const eight = 'x'.repeat(8);
    expect(issuesFor({ ...valid, new_password: eight, confirm_password: eight })).toEqual([]);
    const hundred = 'x'.repeat(100);
    expect(issuesFor({ ...valid, new_password: hundred, confirm_password: hundred })).toEqual([]);
    const long = 'x'.repeat(101);
    expect(issuesFor({ ...valid, new_password: long, confirm_password: long })).toEqual([
      ['new_password', 'mweb.auth.validation.passwordTooLong'],
    ]);
  });

  it('reports a mismatch under the confirm box', () => {
    expect(issuesFor({ ...valid, confirm_password: 'tandoor-43' })).toEqual([
      ['confirm_password', 'mweb.auth.validation.passwordsMismatch'],
    ]);
  });
});
