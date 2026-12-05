import { describe, expect, it } from 'vitest';
import {
  CRM_LEADS_DASHBOARD_LAYOUT,
  CRM_LEADS_DASH_NONE,
  CRM_LEADS_DASH_OTHER,
  crmLeadsDashBarWidth,
  crmLeadsDashDefaults,
  crmLeadsDashLargest,
  crmLeadsDashSections,
  crmLeadsDashShare,
  crmLeadsDashSliceKey,
  crmLeadsDashTileText,
  crmLeadsDashTiles,
  type CrmLeadsDashLike,
} from '../src/crm-leads-dashboard';

/** CRM › Leads › Leads Dashboard: what the portal and the CRM app both show, in the same order and words. */

const dashboard = (over: Partial<CrmLeadsDashLike> = {}): CrmLeadsDashLike => ({
  grand_total: 12,
  totals: {
    total: 10,
    open: 6,
    won: 3,
    lost: 1,
    conversion_rate: 0.3,
    win_rate: 0.75,
    unassigned: 2,
    high_priority: 1,
    overdue_follow_ups: 4,
    qualified: 5,
    avg_quality_score: 61.5,
  },
  whatsapp: { total: 2 },
  ...over,
});

describe('crmLeadsDashTiles', () => {
  it('leads with the grand total, then the CRM and WhatsApp leads, the pipeline, rates and the backlog', () => {
    const tiles = crmLeadsDashTiles(dashboard());
    expect(tiles.map((tile) => [tile.key, tile.value, tile.format])).toEqual([
      ['grandTotal', 12, 'COUNT'],
      ['crmTotal', 10, 'COUNT'],
      ['whatsapp', 2, 'COUNT'],
      ['open', 6, 'COUNT'],
      ['won', 3, 'COUNT'],
      ['lost', 1, 'COUNT'],
      ['conversion', 30, 'PERCENT'],
      ['winRate', 75, 'PERCENT'],
      ['avgQuality', 61.5, 'DECIMAL'],
      ['qualified', 5, 'COUNT'],
      ['unassigned', 2, 'COUNT'],
      ['highPriority', 1, 'COUNT'],
      ['overdue', 4, 'COUNT'],
    ]);
    expect(tiles[0]).toMatchObject({ labelKey: 'crmLeadsDash.tile.grandTotal', tone: 'primary' });
    expect(tiles.find((tile) => tile.key === 'overdue')?.tone).toBe('danger');
  });

  it('leaves the WhatsApp tile out when they are not counted, and shows no rate rather than 0', () => {
    const tiles = crmLeadsDashTiles(
      dashboard({ whatsapp: null, totals: { ...dashboard().totals, conversion_rate: null, win_rate: undefined, avg_quality_score: undefined } })
    );
    expect(tiles.map((tile) => tile.key)).not.toContain('whatsapp');
    expect(tiles.filter((tile) => tile.value === null).map((tile) => tile.key)).toEqual(['conversion', 'winRate', 'avgQuality']);
  });
});

describe('crmLeadsDashSliceKey', () => {
  it('words the reserved keys the same in every group', () => {
    expect(crmLeadsDashSliceKey(CRM_LEADS_DASH_NONE)).toBe('crmLeadsDash.slice.none');
    expect(crmLeadsDashSliceKey(CRM_LEADS_DASH_OTHER, 'band')).toBe('crmLeadsDash.slice.other');
  });

  it('words a worded group’s key, and leaves a value named by the data as it is', () => {
    expect(crmLeadsDashSliceKey('OVERDUE', 'followUp')).toBe('crmLeadsDash.followUp.OVERDUE');
    expect(crmLeadsDashSliceKey('Lucknow')).toBeNull();
  });
});

describe('bars and shares', () => {
  it('draws a bar as its share of the largest, never thinner than 2 when it holds a lead', () => {
    expect(crmLeadsDashBarWidth(50, 100)).toBe(50);
    expect(crmLeadsDashBarWidth(1, 1000)).toBe(2);
    expect(crmLeadsDashBarWidth(0, 10)).toBe(0);
    expect(crmLeadsDashBarWidth(3, 0)).toBe(0);
  });

  it('finds the largest count, 0 with none', () => {
    expect(crmLeadsDashLargest([{ count: 2 }, { count: 9 }, { count: 4 }])).toBe(9);
    expect(crmLeadsDashLargest([])).toBe(0);
  });

  it('gives a share as a whole percent, or none with no whole', () => {
    expect(crmLeadsDashShare(1, 3)).toBe(33);
    expect(crmLeadsDashShare(1, 0)).toBeNull();
  });
});

describe('crmLeadsDashSections', () => {
  it('stacks the portal’s widgets top to bottom, left to right, each once', () => {
    const order = crmLeadsDashSections();
    expect(order.slice(0, 4)).toEqual(['tiles', 'trend', 'by-type', 'stages']);
    expect(order.at(-1)).toBe('owners');
    expect([...order].sort()).toEqual(Object.keys(CRM_LEADS_DASHBOARD_LAYOUT).sort());
  });

  it('keeps every widget inside the 12-column grid without two sharing a cell', () => {
    const cells = new Set<string>();
    for (const slot of Object.values(CRM_LEADS_DASHBOARD_LAYOUT)) {
      expect(slot.x + slot.w).toBeLessThanOrEqual(12);
      for (let x = slot.x; x < slot.x + slot.w; x += 1)
        for (let y = slot.y; y < slot.y + slot.h; y += 1) {
          expect(cells.has(`${x},${y}`)).toBe(false);
          cells.add(`${x},${y}`);
        }
    }
  });
});

describe('crmLeadsDashTileText', () => {
  const words = (key: string, options?: { vars?: Record<string, string | number> }) => `${key}|${JSON.stringify(options?.vars ?? {})}`;
  const tiles = crmLeadsDashTiles(dashboard({ grand_total: 12345 }));
  const byKey = (key: string) => tiles.find((tile) => tile.key === key) ?? tiles[0];
  const [grand, conversion, avg] = [byKey('grandTotal'), byKey('conversion'), byKey('avgQuality')];

  it('writes a count with separators, a decimal as it is, a percent through the words, and no value as "not enough data"', () => {
    expect(crmLeadsDashTileText(grand, words)).toBe((12345).toLocaleString());
    expect(crmLeadsDashTileText(avg, words)).toBe((avg.value ?? 0).toLocaleString());
    expect(crmLeadsDashTileText(conversion, words)).toBe(`crmFunnel.common.percent|{"value":${conversion.value}}`);
    expect(crmLeadsDashTileText({ ...grand, value: null }, words)).toBe('crmFunnel.common.noValue|{}');
  });
});

describe('crmLeadsDashDefaults', () => {
  it('places every section in its layout slot, under its id', () => {
    const defaults = crmLeadsDashDefaults();
    expect(defaults).toHaveLength(Object.keys(CRM_LEADS_DASHBOARD_LAYOUT).length);
    expect(defaults.find((slot) => slot.id === 'owners')).toEqual({ id: 'owners', ...CRM_LEADS_DASHBOARD_LAYOUT.owners });
  });
});
