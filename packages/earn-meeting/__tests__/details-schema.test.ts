import { describe, expect, it } from 'vitest';
import { detailsSchema } from '../src/details-schema';
import { EMPTY_DETAILS } from '../src/flow';
import { fill } from '../src/copy';
import { copy, DETAILS, POLICIES } from '../src/testing';

const schema = detailsSchema(copy, POLICIES);
/** The first message each field gets, the one the form shows under it. */
const messages = (values: unknown) => {
  const result = schema.safeParse(values);
  const shown: Record<string, string> = {};
  if (result.success) return shown;
  for (const issue of result.error.issues) shown[issue.path.join('.')] ??= issue.message;
  return shown;
};

describe('detailsSchema', () => {
  it('books a guest with tidy details, asking nothing about age or policies', () => {
    const parsed = schema.parse({ ...DETAILS, name: '  Asha Rao ', email: ' ASHA@Example.COM ' });
    expect(parsed).toMatchObject({ name: 'Asha Rao', email: 'asha@example.com', create_account: false, accepted_policy_ids: [] });
  });

  it('starts from a form that is not yet valid: no name, email or number', () => {
    expect(messages(EMPTY_DETAILS)).toEqual({ name: copy.nameRequired, email: copy.emailInvalid, phone_number: copy.phoneInvalid });
  });

  it('refuses each malformed field with its own message', () => {
    expect(
      messages({ ...DETAILS, name: 'Asha 99', email: 'asha@', phone_extension: '91x', phone_number: '98', notes: 'x'.repeat(1001) }),
    ).toEqual({
      name: copy.nameInvalid,
      email: copy.emailInvalid,
      phone_extension: copy.dialInvalid,
      phone_number: copy.phoneInvalid,
      notes: copy.notesTooLong,
    });
    expect(messages({ ...DETAILS, name: 'A'.repeat(81) })).toEqual({ name: copy.nameInvalid });
  });

  it('asks for age and names the first policy not accepted once an account is being created', () => {
    expect(messages({ ...DETAILS, create_account: true, accepted_policy_ids: ['p2'] })).toEqual({
      age_confirmed: copy.ageRequired,
      accepted_policy_ids: fill(copy.policyRequired, { title: 'Terms of Service' }),
    });
  });

  it('accepts an account once age is confirmed and every signup policy is accepted', () => {
    expect(messages({ ...DETAILS, create_account: true, age_confirmed: true, accepted_policy_ids: ['p2', 'p1'] })).toEqual({});
  });

  it('holds nothing back on policies when the list is empty (it has not loaded yet)', () => {
    expect(detailsSchema(copy, []).safeParse({ ...DETAILS, create_account: true, age_confirmed: true }).success).toBe(true);
  });
});
