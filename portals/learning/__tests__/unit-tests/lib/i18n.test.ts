import { describe, expect, it } from 'vitest';
import { flattenCatalogue, LEARNING_BUNDLE, MWEB_BUNDLE } from '@duncit/app-settings';
import { LEARNING_FALLBACK } from '../../../src/i18n';

describe('LEARNING_FALLBACK', () => {
  it("ships the console's whole learning.* namespace", () => {
    for (const [key, value] of Object.entries(flattenCatalogue(LEARNING_BUNDLE))) {
      expect(LEARNING_FALLBACK[key]).toBe(value);
    }
  });

  it("ships the player's mweb.tutorials.* words and no other mWeb copy", () => {
    const mweb = flattenCatalogue(MWEB_BUNDLE);
    expect(LEARNING_FALLBACK['mweb.tutorials.play']).toBe(mweb['mweb.tutorials.play']);
    expect(LEARNING_FALLBACK['mweb.tutorials.loadFailed']).toBe(mweb['mweb.tutorials.loadFailed']);
    const mwebKeys = Object.keys(LEARNING_FALLBACK).filter((key) => key.startsWith('mweb.'));
    expect(mwebKeys.every((key) => key.startsWith('mweb.tutorials.'))).toBe(true);
  });
});
