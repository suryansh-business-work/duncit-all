import { describe, expect, it } from 'vitest';
import { PACK_WEIGHT } from '../regex.mjs';

const read = (label) => PACK_WEIGHT.exec(label)?.slice(1, 3);

describe('PACK_WEIGHT', () => {
  it('reads the number and unit of a pack size', () => {
    expect(read('400 g')).toEqual(['400', 'g']);
    expect(read('1.5 kg')).toEqual(['1.5', 'kg']);
    expect(read('Chicken 3KG bag')).toEqual(['3', 'KG']);
  });

  it('reads nothing from a size that is no weight', () => {
    expect(read('Medium')).toBeUndefined();
    expect(read('Pack of 2')).toBeUndefined();
    expect(read('85 grams')).toBeUndefined();
  });
});
