import { describe, expect, it } from 'vitest';
import { crmMyActivityDemos } from '../src/demos/utils/crm-my-activity';

/** The Your recent activity demos the Tech portal's Package Documentation runs: what each says for its mock and for an edited one. */

const [windowDemo, tiles] = crmMyActivityDemos;
const run = <M,>(demo: (typeof crmMyActivityDemos)[number], mock: M) => (demo.compute as (m: M) => Record<string, string[]>)(mock);

describe('crm-my-activity demos', () => {
  it('counts a whole past month and offers the next one', () => {
    expect(run(windowDemo, windowDemo.mock)).toEqual({ Window: ['2026-11-01 → 2026-11-30'], 'Next step offered': ['true'] });
  });

  it('stops this month at today and offers no step into the future', () => {
    const mock = { period: 'month', anchor: '2026-12-02', from: '', to: '', today: '2026-12-15' };
    expect(run(windowDemo, mock)).toEqual({ Window: ['2026-12-01 → 2026-12-15'], 'Next step offered': ['false'] });
  });

  it('asks for both days while a custom To is missing, and falls back to the clock for blank days', () => {
    const mock = { period: 'custom', anchor: '', from: '2026-12-01', to: '', today: '' };
    expect(run(windowDemo, mock).Window).toEqual(['Pick a From and a To day to see your activity.']);
  });

  it('words the three tiles with their hints', () => {
    expect(run(tiles, tiles.mock).Tiles).toEqual([
      'Calls made: 12 (to 9 different people)',
      'Lead status changes: 5 (leads moved to another stage)',
      'Manual logs: 7 (4 added · 2 edited · 1 deleted)',
    ]);
  });
});
