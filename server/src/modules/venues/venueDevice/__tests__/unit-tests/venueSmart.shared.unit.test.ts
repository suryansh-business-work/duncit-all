/**
 * The input rules every Venue Smart call shares: one message for the apps,
 * and each field's first problem for a form to mark.
 */
import type { GraphQLError } from 'graphql';
import { z } from 'zod';
import { badInputField, derivedKey, idField, instantField, isDuplicateKey, iso, parseInput, sessionArg } from '../../venueSmart.shared';

function refused(run: () => unknown) {
  try {
    run();
  } catch (error) {
    const graphql = error as GraphQLError;
    return { message: graphql.message, ...graphql.extensions };
  }
  throw new Error('Expected a refusal');
}

describe('parseInput', () => {
  const schema = z.object({ name: z.string().min(2, { error: 'Too short' }).max(3, { error: 'Too long' }), seats: z.number({ error: 'Seats?' }) });

  it('answers the parsed value', () => {
    expect(parseInput(schema, { name: 'T1', seats: 4 })).toEqual({ name: 'T1', seats: 4 });
  });

  it('refuses with the first message, every message, and each field’s first problem', () => {
    const refusal = refused(() => parseInput(schema, { name: 'x', seats: 'four' }));
    expect(refusal).toEqual({
      message: 'Too short',
      code: 'BAD_USER_INPUT',
      errors: ['Too short', 'Seats?'],
      fields: { name: 'Too short', seats: 'Seats?' },
    });
  });

  it('keeps only the first problem of a field that has two, and names a root problem "input"', () => {
    const twice = z.string().superRefine((_value, ctx) => {
      ctx.addIssue({ code: 'custom', message: 'First', path: ['label'] });
      ctx.addIssue({ code: 'custom', message: 'Second', path: ['label'] });
    });
    expect(refused(() => parseInput(twice, 'x'))).toMatchObject({ fields: { label: 'First' }, errors: ['First', 'Second'] });
    expect(refused(() => parseInput(z.string({ error: 'Text please' }), 4))).toMatchObject({ fields: { input: 'Text please' } });
  });
});

describe('the small helpers', () => {
  it('refuses one field in the shape parseInput uses', () => {
    expect(refused(() => badInputField('source_id', 'Wrong camera'))).toEqual({
      message: 'Wrong camera',
      code: 'BAD_USER_INPUT',
      errors: ['Wrong camera'],
      fields: { source_id: 'Wrong camera' },
    });
  });

  it('reads ids and instants, trimmed', () => {
    expect(idField('Pick one').parse(' 507f1f77bcf86cd799439011 ')).toBe('507f1f77bcf86cd799439011');
    expect(idField('Pick one').safeParse('nope').error?.issues[0].message).toBe('Pick one');
    expect(instantField('When?').parse(' 2026-12-17T10:00:00.000Z ').toISOString()).toBe('2026-12-17T10:00:00.000Z');
    expect(instantField('When?').safeParse('').error?.issues[0].message).toBe('When?');
    expect(instantField('When?').safeParse('yesterday').success).toBe(false);
    expect(instantField('When?').safeParse(5).error?.issues[0].message).toBe('When?');
  });

  it('treats an absent or blank device session as the owner', () => {
    expect(sessionArg(undefined)).toBeNull();
    expect(sessionArg(null)).toBeNull();
    expect(sessionArg('   ')).toBeNull();
    expect(sessionArg(' abc ')).toBe('abc');
  });

  it('derives a key per purpose from the session secret, with the dev fallback when none is set', () => {
    const saved = process.env.JWT_SECRET;
    try {
      process.env.JWT_SECRET = 'top-secret';
      expect(derivedKey('venue_device_session')).toBe('top-secret:venue_device_session');
      expect(derivedKey('venue_device_pairing')).not.toBe(derivedKey('venue_device_session'));
      delete process.env.JWT_SECRET;
      expect(derivedKey('venue_device_pairing')).toBe('dev-secret:venue_device_pairing');
    } finally {
      process.env.JWT_SECRET = saved;
    }
  });

  it('knows a duplicate key error and writes dates as ISO 8601', () => {
    expect(isDuplicateKey({ code: 11000 })).toBe(true);
    expect(isDuplicateKey({ code: 121 })).toBe(false);
    expect(isDuplicateKey(null)).toBe(false);
    expect(isDuplicateKey('E11000')).toBe(false);
    expect(iso(new Date('2026-12-17T00:00:00Z'))).toBe('2026-12-17T00:00:00.000Z');
    expect(iso(null)).toBeNull();
    expect(iso(undefined)).toBeNull();
  });
});
