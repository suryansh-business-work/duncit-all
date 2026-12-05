import { describe, expect, it } from 'vitest';
import { createTheme } from '@mui/material/styles';
import { contactRows, COLOURS, doughnutOf, sliceRows, stageRows, typeSlices } from '@/pages/leads-dashboard/widgetRows';
import { sliceLabel, toDashboardInput, typeColour } from '@/pages/leads-dashboard/dashboardInput';
import { ownerColumns, typeColumns } from '@/pages/leads-dashboard/dashboardColumns';
import { EMPTY_FUNNEL_FILTERS } from '@/forms/lead-funnel-filters';
import { ALL_TYPES } from '@/pages/leads-funnel/funnelInput';
import { englishT } from '../helpers/englishT';
import { dashboardFixture } from './fixtures';

const theme = createTheme();
const t = englishT();
const { palette } = theme;

describe('toDashboardInput', () => {
  it('asks for the funnel filters plus the picked priority, and leaves priority out when none is picked', () => {
    expect(toDashboardInput({ ...EMPTY_FUNNEL_FILTERS, priority: 'High', city: ' Pune ' }, 'HOST_LEAD')).toEqual({
      entity_type: 'HOST_LEAD',
      city: 'Pune',
      priority: 'High',
    });
    expect(toDashboardInput(EMPTY_FUNNEL_FILTERS, ALL_TYPES)).toEqual({});
  });
});

describe('sliceLabel and typeColour', () => {
  it('words reserved and grouped keys and shows a data value as it is', () => {
    expect(sliceLabel(t, '__none')).toBe('Not set');
    expect(sliceLabel(t, '__other')).toBe('Others');
    expect(sliceLabel(t, 'OVERDUE', 'followUp')).toBe('Overdue');
    expect(sliceLabel(t, 'Instagram')).toBe('Instagram');
  });

  it('gives each lead type its own colour and an unknown one the muted text colour', () => {
    expect(typeColour(theme, 'VENUE_LEAD')).toBe(palette.primary.main);
    expect(typeColour(theme, 'HOST_LEAD')).toBe(palette.info.main);
    expect(typeColour(theme, 'ECOMM_LEAD')).toBe(palette.warning.main);
    expect(typeColour(theme, 'CREATOR_LEAD')).toBe(palette.secondary.main);
    expect(typeColour(theme, 'COMMUNITY_LEAD')).toBe(palette.error.main);
    expect(typeColour(theme, 'WHATSAPP')).toBe(palette.success.main);
    expect(typeColour(theme, 'PARTNER_LEAD')).toBe(palette.text.secondary);
  });
});

describe('widget rows', () => {
  it('colours a slice by what it means, mutes keys the map does not name, and falls back to one colour or primary', () => {
    const dashboard = dashboardFixture();
    expect(sliceRows(t, theme, dashboard.priorities, { colours: COLOURS.PRIORITY })).toEqual([
      { key: 'High', label: 'High', count: 7, colour: palette.error.main },
      { key: 'Medium', label: 'Medium', count: 20, colour: palette.warning.main },
      { key: '__none', label: 'Not set', count: 13, colour: palette.text.secondary },
    ]);
    expect(sliceRows(t, theme, dashboard.cities, { colour: COLOURS.info }).map((row) => row.colour)).toEqual([palette.info.main, palette.info.main]);
    expect(sliceRows(t, theme, dashboard.ages, { group: 'age' })[0]).toEqual({ key: 'D0_7', label: '0–7 days', count: 12, colour: palette.primary.main });
    expect(doughnutOf([{ key: 'a', label: 'A', count: 1, colour: '#000', caption: 'x' }])).toEqual([{ key: 'a', label: 'A', count: 1, colour: '#000' }]);
  });

  it('lists every lead type, then the WhatsApp leads only while they are counted', () => {
    expect(typeSlices(t, theme, dashboardFixture()).map(({ key, label, count }) => [key, label, count])).toEqual([
      ['VENUE_LEAD', 'Venue leads', 25],
      ['HOST_LEAD', 'Host leads', 15],
      ['WHATSAPP', 'WhatsApp leads', 6],
    ]);
    expect(typeSlices(t, theme, dashboardFixture({ whatsapp: null })).map((slice) => slice.key)).toEqual(['VENUE_LEAD', 'HOST_LEAD']);
  });

  it('draws each stage in its tone', () => {
    expect(stageRows(t, theme, dashboardFixture())).toEqual([
      { key: 'New', label: 'New', count: 20, colour: palette.info.main },
      { key: 'Won', label: 'Won', count: 8, colour: palette.success.main },
    ]);
  });

  it('gives each contact detail as a share of every lead, and 0% when there are no CRM leads to divide by', () => {
    const rows = contactRows(t, theme, dashboardFixture());
    expect(rows.map((row) => [row.key, row.label, row.caption])).toEqual([
      ['phone', 'With a phone number', '30 of 40 (75%)'],
      ['email', 'With an email', '10 of 40 (25%)'],
      ['instagram', 'With Instagram', '20 of 40 (50%)'],
      ['website', 'With a website', '0 of 40 (0%)'],
    ]);
    const none = dashboardFixture({ totals: { ...dashboardFixture().totals, total: 0 } });
    expect(contactRows(t, theme, none)[0].caption).toBe('30 of 0 (0%)');
  });
});

describe('table columns', () => {
  it('words the lead type, the conversion and the average score, with "Not enough data" where there is none', () => {
    const [venue, host] = dashboardFixture().by_type;
    const getters = typeColumns(t).filter((column) => column.valueGetter);
    expect(getters.map((column) => column.valueGetter?.(venue))).toEqual(['Venue leads', '20%', '61.5']);
    expect(getters.map((column) => column.valueGetter?.(host))).toEqual(['Host leads', 'Not enough data', 'Not enough data']);
  });

  it('heads the owner table with the owner and their counts', () => {
    expect(ownerColumns(t).map((column) => column.headerName)).toEqual(['Owner', 'Leads', 'Open', 'Won', 'Overdue']);
  });
});
