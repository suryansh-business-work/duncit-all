import { describe, expect, it } from 'vitest';
import { itemAt } from '../src/indexed';

describe('itemAt', () => {
  it('reads an entry of an array or a typed tensor, zero included', () => {
    expect(itemAt([0.5, 0.4, 0], 2)).toBe(0);
    expect(itemAt(Float32Array.of(0.25, 0.75), 1)).toBe(0.75);
    const track = { id: 3 };
    expect(itemAt([track], 0)).toBe(track);
  });

  it('throws past either end instead of handing back undefined', () => {
    expect(() => itemAt([1, 2], 2)).toThrow(new RangeError('venue-vision:index=2,length=2'));
    expect(() => itemAt(new Float32Array(0), -1)).toThrow(RangeError);
  });
});
