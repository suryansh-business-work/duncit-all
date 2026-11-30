import { describe, expect, it } from 'vitest';
import { vocabularyColors, vocabularyOptions, type ChipVocabulary } from '../src/chipVocabulary';

const STORES: ChipVocabulary = {
  IMAGEKIT: { key: 'uploads.store.imagekit', color: 'info' },
  VPS: { key: 'uploads.store.vps', color: 'warning' },
};

describe('chip vocabulary helpers', () => {
  it('maps every value to its chip colour', () => {
    expect(vocabularyColors(STORES)).toEqual({ IMAGEKIT: 'info', VPS: 'warning' });
  });

  it('builds enum options with labels in the reader’s language, in declaration order', () => {
    const t = (key: string) => (key === 'uploads.store.vps' ? 'VPS store' : 'ImageKit');
    expect(vocabularyOptions(STORES, t)).toEqual([
      { value: 'IMAGEKIT', label: 'ImageKit' },
      { value: 'VPS', label: 'VPS store' },
    ]);
  });

  it('gives nothing for an empty vocabulary', () => {
    expect(vocabularyColors({})).toEqual({});
    expect(vocabularyOptions({}, (k) => k)).toEqual([]);
  });
});
