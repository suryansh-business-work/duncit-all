import { describe, expect, it } from 'vitest';

import {
  isHttpsAddress,
  makeWaGroupCreateSchema,
  makeWaGroupPhonesSchema,
  makeWaGroupPostSchema,
  makeWaGroupSingleSchema,
  waGroupPhonesOf,
  type WaGroupFormMessages,
} from '../src/schemas';

const m: WaGroupFormMessages = {
  required: 'required',
  tooLong: (max) => `max ${max}`,
  https: 'https',
  phones: 'phones',
};

const firstError = (result: { success: boolean; error?: { issues: { message: string; path: PropertyKey[] }[] } }) => result.error?.issues[0];

describe('isHttpsAddress', () => {
  it('takes an https address only', () => {
    expect(isHttpsAddress('https://duncit.com/a.png')).toBe(true);
    expect(isHttpsAddress('http://duncit.com/a.png')).toBe(false);
    expect(isHttpsAddress('not a url')).toBe(false);
    expect(isHttpsAddress('')).toBe(false);
  });
});

describe('waGroupPhonesOf', () => {
  it('reads one number a line and drops blank lines', () => {
    expect(waGroupPhonesOf(' +919876543210 \n\n  \n+14155550123')).toEqual(['+919876543210', '+14155550123']);
    expect(waGroupPhonesOf('')).toEqual([]);
  });
});

describe('makeWaGroupPhonesSchema', () => {
  const schema = makeWaGroupPhonesSchema(m);

  it('takes numbers with a country code, spaces and dashes allowed', () => {
    expect(schema.safeParse({ value: '+91 98765-43210\n+14155550123' }).success).toBe(true);
  });

  it('asks for at least one number', () => {
    expect(firstError(schema.safeParse({ value: ' \n ' }))?.message).toBe('required');
  });

  it('refuses a number too short to carry a country code', () => {
    const result = schema.safeParse({ value: '+919876543210\n12345' });
    expect(result.success).toBe(false);
    expect(firstError(result)?.message).toBe('phones');
  });
});

describe('makeWaGroupPostSchema', () => {
  const schema = makeWaGroupPostSchema(m);

  it('takes words alone, a picture alone, or both', () => {
    expect(schema.safeParse({ text: 'Hello', image_url: '' }).success).toBe(true);
    expect(schema.safeParse({ text: '', image_url: 'https://duncit.com/a.png' }).success).toBe(true);
    expect(schema.safeParse({ text: 'Hi', image_url: 'https://duncit.com/a.png' }).success).toBe(true);
  });

  it('needs words or a picture, and says so on the words field', () => {
    const issue = firstError(schema.safeParse({ text: '   ', image_url: '  ' }));
    expect(issue?.message).toBe('required');
    expect(issue?.path).toEqual(['text']);
  });

  it('refuses a picture address that is not https', () => {
    expect(firstError(schema.safeParse({ text: 'Hi', image_url: 'http://duncit.com/a.png' }))?.message).toBe('https');
  });

  it('stops at 4000 characters', () => {
    expect(schema.safeParse({ text: 'a'.repeat(4000), image_url: '' }).success).toBe(true);
    expect(firstError(schema.safeParse({ text: 'a'.repeat(4001), image_url: '' }))?.message).toBe('max 4000');
  });
});

describe('makeWaGroupCreateSchema', () => {
  const schema = makeWaGroupCreateSchema(m);

  it('takes a name and the first people', () => {
    expect(schema.parse({ name: '  Runners  ', phones: '+919876543210' })).toEqual({ name: 'Runners', phones: '+919876543210' });
  });

  it('needs a name of at most 100 characters', () => {
    expect(firstError(schema.safeParse({ name: ' ', phones: '+919876543210' }))?.message).toBe('required');
    expect(schema.safeParse({ name: 'a'.repeat(100), phones: '+919876543210' }).success).toBe(true);
    expect(firstError(schema.safeParse({ name: 'a'.repeat(101), phones: '+919876543210' }))?.message).toBe('max 100');
  });

  it('checks the numbers the same way as adding people', () => {
    expect(firstError(schema.safeParse({ name: 'Runners', phones: '' }))?.message).toBe('required');
    expect(firstError(schema.safeParse({ name: 'Runners', phones: '12345' }))?.message).toBe('phones');
  });
});

describe('makeWaGroupSingleSchema', () => {
  it('a name is needed and stops at 100 characters', () => {
    const schema = makeWaGroupSingleSchema(m, 'text');
    expect(schema.safeParse({ value: 'Runners' }).success).toBe(true);
    expect(firstError(schema.safeParse({ value: '  ' }))?.message).toBe('required');
    expect(firstError(schema.safeParse({ value: 'a'.repeat(101) }))?.message).toBe('max 100');
  });

  it('a description stops at 2048 characters', () => {
    const schema = makeWaGroupSingleSchema(m, 'description');
    expect(schema.safeParse({ value: 'a'.repeat(2048) }).success).toBe(true);
    expect(firstError(schema.safeParse({ value: 'a'.repeat(2049) }))?.message).toBe('max 2048');
    expect(firstError(schema.safeParse({ value: '' }))?.message).toBe('required');
  });

  it('a picture must be an https address of at most 2048 characters', () => {
    const schema = makeWaGroupSingleSchema(m, 'picture');
    expect(schema.safeParse({ value: 'https://duncit.com/a.png' }).success).toBe(true);
    expect(firstError(schema.safeParse({ value: '' }))?.message).toBe('https');
    expect(firstError(schema.safeParse({ value: 'ftp://duncit.com/a.png' }))?.message).toBe('https');
    expect(firstError(schema.safeParse({ value: `https://duncit.com/${'a'.repeat(2040)}` }))?.message).toBe('max 2048');
  });
});
