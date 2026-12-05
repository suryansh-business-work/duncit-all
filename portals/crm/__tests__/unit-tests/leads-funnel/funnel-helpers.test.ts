import { describe, expect, it } from 'vitest';
import { createTheme } from '@mui/material/styles';
import { createDuncitTheme, tokens, contrastRatio } from '@duncit/theme';
import type { CrmStageTone } from '@duncit/utils';
import { EMPTY_FUNNEL_FILTERS } from '@/forms/lead-funnel-filters';
import { ALL_TYPES, funnelTabs, toFunnelInput } from '@/pages/leads-funnel/funnelInput';
import { daysText, oneDecimal, percentText } from '@/pages/leads-funnel/funnelFormat';
import { stageColours } from '@/lib/stageTone';
import { leadStatusesOf } from '@/lib/leadKinds';
import type { CrmOptionGroup } from '@/api/crm.types';
import { englishT } from '../helpers/englishT';

describe('toFunnelInput', () => {
  it('sends nothing for the all-types tab with no filters', () => {
    expect(toFunnelInput(EMPTY_FUNNEL_FILTERS, ALL_TYPES)).toEqual({});
  });

  it('sends the lead type, dates as calendar days, and only the filters that are set (never the dashboard-only priority)', () => {
    const filters = { from: new Date(2026, 10, 1, 23, 30), to: new Date(2026, 10, 30), lead_source: 'Referral', city: '  Pune  ', assigned_user_id: 'u-1', priority: 'High' };
    expect(toFunnelInput(filters, 'ECOMM_LEAD')).toEqual({
      entity_type: 'ECOMM_LEAD',
      from: '2026-11-01',
      to: '2026-11-30',
      lead_source: 'Referral',
      city: 'Pune',
      assigned_user_id: 'u-1',
    });
    expect(toFunnelInput({ ...EMPTY_FUNNEL_FILTERS, city: '   ' }, 'VENUE_LEAD')).toEqual({ entity_type: 'VENUE_LEAD' });
  });

  it('offers all lead types first, then each type in Leads-menu order', () => {
    expect(funnelTabs(englishT()).map((tab) => tab.value)).toEqual([ALL_TYPES, 'VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD']);
  });
});

describe('funnel number formatting', () => {
  it('rounds rates to whole percentages and says when there is nothing to divide', () => {
    const t = englishT();
    expect(percentText(t, 0.444)).toBe('44%');
    expect(percentText(t, 0)).toBe('0%');
    expect(percentText(t, null)).toBe('Not enough data');
    expect(percentText(t, undefined)).toBe('Not enough data');
  });

  it('counts days with the right plural and one decimal for averages', () => {
    const t = englishT();
    expect(daysText(t, 1.2)).toBe('1 day');
    expect(daysText(t, 11.6)).toBe('12 days');
    expect(daysText(t, null)).toBe('Not enough data');
    expect(oneDecimal(21.35)).toBe(21.4);
    expect(oneDecimal(3)).toBe(3);
  });
});

describe('stageColours', () => {
  const TONES: CrmStageTone[] = ['PRIMARY', 'INFO', 'ACCENT', 'SECONDARY', 'WARNING', 'SUCCESS', 'ERROR', 'NEUTRAL'];

  it.each(['light', 'dark'] as const)('gives every tone a fill whose text clears WCAG AA in %s mode', (mode) => {
    const theme = createDuncitTheme(mode);
    for (const tone of TONES) {
      const { fill, text } = stageColours(theme, tone);
      expect(contrastRatio(fill, text)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('maps tones onto the console palette, with the decorative teal for ACCENT per mode', () => {
    const light = createDuncitTheme('light');
    expect(stageColours(light, 'SUCCESS').fill).toBe(light.palette.success.main);
    expect(stageColours(light, 'ACCENT').fill).toBe(tokens.semantic.accent);
    expect(stageColours(createDuncitTheme('dark'), 'ACCENT').fill).toBe(tokens.dark.semantic.accent);
  });

  it('draws an unknown tone as neutral, and lets MUI pick the text on a non-hex fill', () => {
    const muiDefault = createTheme();
    const neutral = stageColours(muiDefault, 'NEUTRAL');
    expect(neutral.fill).toBe(muiDefault.palette.text.secondary);
    expect(neutral.text).toBe(muiDefault.palette.getContrastText(neutral.fill));
    expect(stageColours(muiDefault, 'PURPLE' as CrmStageTone).fill).toBe(neutral.fill);
  });
});

describe('leadStatusesOf', () => {
  it('reads each lead type’s own stage names, and nothing while the config lacks them', () => {
    const config = { venue_lead_statuses: ['Visit'], host_lead_statuses: ['Call'], ecomm_lead_statuses: ['Catalogue'], creator_lead_statuses: ['Pitch'] } as unknown as CrmOptionGroup;
    expect(leadStatusesOf(config, 'VENUE_LEAD')).toEqual(['Visit']);
    expect(leadStatusesOf(config, 'HOST_LEAD')).toEqual(['Call']);
    expect(leadStatusesOf(config, 'ECOMM_LEAD')).toEqual(['Catalogue']);
    expect(leadStatusesOf(config, 'CREATOR_LEAD')).toEqual(['Pitch']);
    expect(leadStatusesOf(config, 'COMMUNITY_LEAD')).toEqual([]);
  });
});
