import { describe, expect, it } from 'vitest';
import { bookingCopy, fill } from '../src/copy';
import { copy, english } from './fixtures';

describe('bookingCopy', () => {
  it('reads every key from the earnRoles.booking catalogue, and the code clocks from their own', () => {
    const asked: string[] = [];
    const words = bookingCopy((key) => {
      asked.push(key);
      return `<${key}>`;
    });

    expect(asked.every((key) => key.startsWith('earnRoles.booking.') || key.startsWith('otpTimer.'))).toBe(true);
    expect(new Set(asked).size).toBe(asked.length);
    expect(words.back).toBe('<earnRoles.booking.back>');
  });

  it('has shipped English for every key, so a page with no server catalogue still reads', () => {
    expect(() => bookingCopy(english)).not.toThrow();
    expect(copy.progress).toContain('{current}');
  });
});

describe('fill', () => {
  it('puts the values into their placeholders', () => {
    expect(fill(copy.progress, { current: 2, total: 5 })).toBe('Step 2 of 5');
    expect(fill('Hi {name}', { name: 'Asha' })).toBe('Hi Asha');
  });
});
