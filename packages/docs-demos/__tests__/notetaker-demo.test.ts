import { describe, expect, it } from 'vitest';
import notetakerDemos from '../src/demos/notetaker';

/** The Notetaker health cards demo the Tech portal's Package Documentation runs, with the shipped English copy. */

const demo = notetakerDemos.demos.find((entry) => entry.id === 'health');
type Card = { key: string; value: string; tone?: string };
const loginCard = (mock: Record<string, unknown>) => {
  const compute = demo?.compute as (m: Record<string, unknown>) => { Cards: Card[] };
  return compute({ ...(demo?.mock as Record<string, unknown>), ...mock }).Cards.find((card) => card.key === 'login');
};

describe('notetaker health demo', () => {
  it('starts signed in, with a sign-in card that needs no look', () => {
    expect(loginCard({})).toMatchObject({ value: 'Signed in' });
    expect(loginCard({})?.tone).toBeUndefined();
  });

  it('turns the sign-in card red when the login is gone, as its note says', () => {
    expect(loginCard({ login_state: 'LOGIN_REQUIRED' })?.tone).toBe('error');
  });
});
