import { describe, expect, it } from 'vitest';
import { PHONE_TYPING } from '../regex.mjs';

describe('PHONE_TYPING', () => {
  it.each(['9876543210', '+91 98765 43210', '(022) 4000-1234', '+', '98'])(
    'reads %s as a number being typed',
    (value) => {
      expect(PHONE_TYPING.test(value)).toBe(true);
    },
  );

  it.each(['riya@duncit.com', 'riya', '98765a', '9876543210@x', ''])(
    'reads %s as not a number',
    (value) => {
      expect(PHONE_TYPING.test(value)).toBe(false);
    },
  );
});
