import { describe, expect, it } from 'vitest';
import { MWEB_BUNDLE } from '../../i18n/src/bundles/mweb';
import { howToBook } from '../src';

const words = (key: string): string => {
  const found = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], MWEB_BUNDLE);
  if (typeof found !== 'string') throw new Error(`no copy for ${key}`);
  return found;
};

describe('howToBook', () => {
  const guide = howToBook(words);

  it('walks from picking a pod to showing up, in that order', () => {
    expect(guide.steps.map((step) => step.key)).toEqual(['pick', 'book', 'ticket', 'enjoy']);
    for (const step of guide.steps) {
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.text.length).toBeGreaterThan(0);
    }
  });

  it('states the rules of leaving and of bringing someone', () => {
    const answer = (key: string) => guide.questions.find((question) => question.key === key)?.answer ?? '';
    expect(answer('cancel')).toMatch(/until the pod starts/);
    expect(answer('cancel')).toMatch(/only if someone fills your spot/);
    expect(answer('friend')).toMatch(/more than one seat/);
    expect(answer('friend')).toMatch(/free pod is one seat each/i);
  });
});
