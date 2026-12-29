import { describe, expect, it } from 'vitest';
import {
  identifierDefaults,
  loginPasswordDefaults,
  makeIdentifierSchema,
  makeLoginPasswordSchema,
  makeQuickSignupSchema,
  makeSocialSignupSchema,
  quickSignupDefaults,
  readContactIdentifier,
  socialSignupDefaults,
  splitName,
} from '../src/schemas/quick-auth';

/** Echoes the key, so a failure names the rule that raised it. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}:${Object.values(options.vars).join(',')}` : key;

type Parsed = { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } };

/** The first message against each box. */
function errorsOf(result: Parsed): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of result.error?.issues ?? []) {
    out[String(issue.path[0])] ??= issue.message;
  }
  return out;
}

describe('readContactIdentifier', () => {
  it('reads an empty or blank box as nothing', () => {
    expect(readContactIdentifier('').kind).toBe('EMPTY');
    expect(readContactIdentifier('   ').kind).toBe('EMPTY');
    expect(readContactIdentifier(undefined as unknown as string).kind).toBe('EMPTY');
  });

  it('reads an address, trimmed and lower-cased', () => {
    expect(readContactIdentifier('  Riya@Duncit.com ')).toEqual({
      kind: 'EMAIL',
      email: 'riya@duncit.com',
      phoneNumber: '',
      otherDialCode: false,
    });
  });

  it('reads a number as its national digits', () => {
    expect(readContactIdentifier('98765 43210')).toEqual({
      kind: 'PHONE',
      email: '',
      phoneNumber: '9876543210',
      otherDialCode: false,
    });
  });

  it('drops a dial code that was pasted along with the number', () => {
    expect(readContactIdentifier('+91 98765-43210').phoneNumber).toBe('9876543210');
    expect(readContactIdentifier('+44 7700 900123', '+44')).toMatchObject({
      phoneNumber: '7700900123',
      otherDialCode: false,
    });
  });

  it('flags a number carrying a different country code from the one picked', () => {
    expect(readContactIdentifier('+44 7700 900123')).toMatchObject({
      kind: 'PHONE',
      otherDialCode: true,
    });
  });
});

describe('splitName', () => {
  it('splits the first word from the rest', () => {
    expect(splitName('  Anita  Kumari Sharma ')).toEqual({ first: 'Anita', last: 'Kumari Sharma' });
  });

  it('leaves the surname empty for a single word, and both empty for nothing', () => {
    expect(splitName('Anita')).toEqual({ first: 'Anita', last: '' });
    expect(splitName('')).toEqual({ first: '', last: '' });
    expect(splitName(undefined as unknown as string)).toEqual({ first: '', last: '' });
  });
});

describe('makeIdentifierSchema', () => {
  const schema = makeIdentifierSchema(t);
  const parse = (identifier: string, phoneExtension = '+91') =>
    schema.safeParse({ identifier, phoneExtension });

  it('takes a real address or a real number', () => {
    expect(parse('riya@duncit.com').success).toBe(true);
    expect(parse('9876543210').success).toBe(true);
  });

  it('starts blank on the Indian dial code', () => {
    expect(identifierDefaults).toEqual({ identifier: '', phoneExtension: '+91' });
  });

  it.each([
    ['', 'mweb.auth.validation.identifierRequired'],
    ['riya@', 'mweb.auth.validation.identifierInvalid'],
    [`${'a'.repeat(250)}@duncit.com`, 'mweb.auth.validation.identifierInvalid'],
    ['98765', 'mweb.signup.validation.phoneInvalid'],
    ['+44 7700 900123', 'mweb.auth.validation.dialMismatch'],
  ])('refuses %s', (identifier, message) => {
    expect(errorsOf(parse(identifier))).toEqual({ identifier: message });
  });

  it('refuses a dial code that is not one', () => {
    expect(errorsOf(parse('riya@duncit.com', 'IN')).phoneExtension).toBe(
      'mweb.signup.validation.codeInvalid',
    );
  });
});

describe('makeLoginPasswordSchema', () => {
  const schema = makeLoginPasswordSchema(t);

  it('asks for eight characters', () => {
    expect(schema.safeParse({ password: 'eight888' }).success).toBe(true);
    expect(errorsOf(schema.safeParse(loginPasswordDefaults))).toEqual({
      password: 'mweb.auth.validation.passwordMin',
    });
  });
});

describe('makeQuickSignupSchema', () => {
  const schema = makeQuickSignupSchema(t, 18);
  const email = {
    ...quickSignupDefaults,
    name: 'Riya Sharma',
    identifier: 'riya@duncit.com',
    password: 'eight888',
    consent: true,
  };

  it('takes an address with a password', () => {
    expect(schema.safeParse(email).success).toBe(true);
  });

  it('takes a number with no password', () => {
    expect(schema.safeParse({ ...email, identifier: '9876543210', password: '' }).success).toBe(true);
  });

  it('asks a password of an address', () => {
    expect(errorsOf(schema.safeParse({ ...email, password: 'short' }))).toEqual({
      password: 'mweb.auth.validation.passwordMin',
    });
  });

  it('refuses a password longer than the server stores', () => {
    expect(errorsOf(schema.safeParse({ ...email, password: 'a'.repeat(129) })).password).toBe(
      'mweb.auth.validation.passwordTooLong',
    );
  });

  it('names every empty box at once, with the age in the consent line', () => {
    expect(errorsOf(schema.safeParse(quickSignupDefaults))).toEqual({
      name: 'mweb.signup.validation.nameRequired',
      consent: 'mweb.signup.validation.consentRequired:18',
      identifier: 'mweb.auth.validation.identifierRequired',
    });
  });

  it.each([
    ['A', 'mweb.signup.validation.nameMin'],
    ['a'.repeat(81), 'mweb.signup.validation.nameTooLong'],
    ['Riya 2', 'mweb.signup.validation.namePattern'],
  ])('refuses the name %s', (name, message) => {
    expect(errorsOf(schema.safeParse({ ...email, name })).name).toBe(message);
  });

  it('takes a referral code in either case and refuses a mistyped one', () => {
    expect(schema.safeParse({ ...email, referralCode: 'dun-1a2b3c' }).success).toBe(true);
    expect(errorsOf(schema.safeParse({ ...email, referralCode: 'DUN-1' })).referralCode).toBe(
      'mweb.referral.validation.codePattern',
    );
  });

  it('defaults to the admin minimum age when none is given', () => {
    expect(errorsOf(makeQuickSignupSchema(t).safeParse(quickSignupDefaults)).consent).toBe(
      'mweb.signup.validation.consentRequired:18',
    );
  });
});

describe('makeSocialSignupSchema', () => {
  it('asks only for the name and the tick', () => {
    const schema = makeSocialSignupSchema(t, 21);
    expect(schema.safeParse({ ...socialSignupDefaults, name: 'Riya', consent: true }).success).toBe(true);
    expect(errorsOf(schema.safeParse(socialSignupDefaults))).toEqual({
      name: 'mweb.signup.validation.nameRequired',
      consent: 'mweb.signup.validation.consentRequired:21',
    });
  });

  it('defaults to the admin minimum age when none is given', () => {
    expect(errorsOf(makeSocialSignupSchema(t).safeParse(socialSignupDefaults)).consent).toBe(
      'mweb.signup.validation.consentRequired:18',
    );
  });
});
