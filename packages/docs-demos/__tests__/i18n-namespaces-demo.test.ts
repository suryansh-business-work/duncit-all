import { describe, expect, it } from 'vitest';
import i18nDemos from '../src/demos/i18n';

type Answer = Record<'Asked for when the app opens' | 'Fetched when a screen reads them', string[]>;
type Demo = { id: string; mock: { shipped: Record<string, string>; read: string[] }; compute: (mock: unknown) => Answer };

const demo = (i18nDemos as unknown as { demos: Demo[] }).demos.find((entry) => entry.id === 'namespaces') as Demo;

describe('the i18n namespaces demo', () => {
  it('asks up front for what ships, and later only for what a screen reads beyond it', () => {
    expect(demo.compute(demo.mock)).toEqual({
      'Asked for when the app opens': ['mweb', 'shell'],
      'Fetched when a screen reads them': ['crm'],
    });
  });

  it('has nothing more to fetch when every key read is already covered', () => {
    const answer = demo.compute({ ...demo.mock, read: ['shell.nav.back'] });
    expect(answer['Fetched when a screen reads them']).toEqual([]);
  });
});
