import { describe, expect, it } from 'vitest';
import { crmLeadsDashboardDemos } from '../src/demos/utils/crm-leads-dashboard';

/** The Leads Dashboard demos the Tech portal's Package Documentation runs: what each says for its mock and for an edited one. */

const [tiles, slices] = crmLeadsDashboardDemos;
const run = <M,>(demo: (typeof crmLeadsDashboardDemos)[number], mock: M) => (demo.compute as (m: M) => Record<string, string[]>)(mock);

describe('crm-leads-dashboard demos', () => {
  it('words every tile for the sample, the grand total adding the WhatsApp leads', () => {
    expect(run(tiles, tiles.mock).Tiles).toEqual([
      'Total leads: 46',
      'CRM leads: 40',
      'WhatsApp leads: 6',
      'Open: 28',
      'Won: 8',
      'Lost: 4',
      'Conversion: 20%',
      'Win rate: 67%',
      `Avg quality score: ${(54.3).toLocaleString()}`,
      'Qualified: 0',
      'Unassigned: 0',
      'High priority: 0',
      'Overdue follow-ups: 0',
    ]);
  });

  it('drops the WhatsApp tile when they are left out, and says "Not enough data" for rates with nothing to divide', () => {
    const lines = run(tiles, { crm_leads: 0, whatsapp_leads: -1, won: 0, lost: 0, avg_quality: -1 }).Tiles;
    expect(lines[0]).toBe('Total leads: 0');
    expect(lines.some((line) => line.startsWith('WhatsApp leads'))).toBe(false);
    expect(lines.filter((line) => line.endsWith('Not enough data'))).toEqual([
      'Conversion: Not enough data',
      'Win rate: Not enough data',
      'Avg quality score: Not enough data',
    ]);
    // More closed than counted leaves no open lead rather than a negative one.
    expect(run(tiles, { crm_leads: 2, whatsapp_leads: 0, won: 2, lost: 1, avg_quality: 70 }).Tiles).toContain('Open: 0');
  });

  it('words each follow-up bucket, shows a source as it is, and draws each as wide as its share of the largest', () => {
    expect(run(slices, slices.mock).Bars).toEqual([
      'Overdue: 3 · 21% wide',
      'Due today: 2 · 14% wide',
      'Upcoming: 9 · 64% wide',
      'Not set: 14 · 100% wide',
    ]);
    expect(run(slices, { group: '', slices: [{ key: 'Instagram', count: 4 }, { key: '__other', count: 2 }] }).Bars).toEqual([
      'Instagram: 4 · 100% wide',
      'Others: 2 · 50% wide',
    ]);
  });
});
