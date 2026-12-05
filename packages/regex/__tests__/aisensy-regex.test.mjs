import { describe, expect, it } from 'vitest';
import { AISENSY_PROJECT_ID, isAisensyProjectId } from '../regex.mjs';

describe('AISENSY_PROJECT_ID', () => {
  it('takes the 24 hex characters of an AiSensy dashboard URL, in either case', () => {
    for (const value of ['64f1a2b3c4d5e6f708192a3b', '64F1A2B3C4D5E6F708192A3B', '000000000000000000000000']) {
      expect(isAisensyProjectId(value)).toBe(true);
    }
  });

  it('refuses a project name, a short or long id, a non-hex letter, spaces and an empty value', () => {
    for (const value of ['Duncit Main', '64f1a2b3c4d5e6f708192a3', '64f1a2b3c4d5e6f708192a3b0', '64f1a2b3c4d5e6f708192a3g', ' 64f1a2b3c4d5e6f708192a3b', '']) {
      expect(isAisensyProjectId(value)).toBe(false);
    }
  });

  it('carries no global flag, so the same pattern answers twice alike', () => {
    expect(AISENSY_PROJECT_ID.global).toBe(false);
    expect(AISENSY_PROJECT_ID.test('64f1a2b3c4d5e6f708192a3b')).toBe(true);
    expect(AISENSY_PROJECT_ID.test('64f1a2b3c4d5e6f708192a3b')).toBe(true);
  });
});
