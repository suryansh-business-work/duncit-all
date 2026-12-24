import { describe, expect, it } from 'vitest';
import { fallbackT } from '@duncit/shell';
import { buildLearningNav } from '../../../src/layout/learning-nav';

const PORTALS = [
  { portal: 'crm', label: 'CRM & Calling', count: 3 },
  { portal: 'finance', label: null, count: 1 },
];

describe('buildLearningNav', () => {
  it('gives a person a dashboard and one entry per console they may watch, and no manager entries', () => {
    const nav = buildLearningNav({ portals: PORTALS, manager: false, t: fallbackT });

    expect(nav.map((item) => item.label)).toEqual(['Dashboard', 'My training']);
    expect(nav[1]?.children?.map((child) => [child.label, child.to])).toEqual([
      ['CRM & Calling', '/p/crm'],
      ['Finance', '/p/finance'],
    ]);
  });

  it('leaves out My training when there is no console to watch', () => {
    expect(buildLearningNav({ portals: [], manager: false, t: fallbackT }).map((item) => item.label)).toEqual(['Dashboard']);
  });

  it('adds Team progress and Video uploads for a manager', () => {
    const nav = buildLearningNav({ portals: PORTALS, manager: true, t: fallbackT });

    expect(nav.map((item) => item.label)).toEqual(['Dashboard', 'My training', 'Team progress', 'Settings']);
    expect(nav[2]?.to).toBe('/team');
    expect(nav[3]?.children?.[0]).toMatchObject({ label: 'Video uploads', to: '/settings/uploads' });
  });
});
