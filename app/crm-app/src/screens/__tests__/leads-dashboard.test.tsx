import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { act, fireEvent, screen, within } from '@testing-library/react-native';

import {
  CrmAppDashboardLayoutDocument,
  CrmAppSaveDashboardLayoutDocument,
} from '@/graphql/dashboard';
import { CrmAppAssignableUsersDocument } from '@/graphql/leadEditor';
import {
  CrmAppLeadsDashboardDocument,
  CrmAppLeadsDashboardOptionsDocument,
} from '@/graphql/leadsDashboard';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { ApiError } from '@/utils/errors';
import { LeadsDashboardScreen } from '../leads-dashboard/LeadsDashboardScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** CRM › Leads › Leads Dashboard: the portal page's sections, filters, states, sharing and arrangement. */

const request = gqlRequest as jest.Mock;
const slice = (key: string, count: number) => ({ key, count });
const dashboard = (over: object = {}) => ({
  entity_type: null,
  grand_total: 46,
  totals: {
    total: 40,
    open: 28,
    won: 8,
    lost: 4,
    conversion_rate: 0.2,
    win_rate: 0.6667,
    unassigned: 5,
    high_priority: 7,
    overdue_follow_ups: 3,
    scored: 30,
    qualified: 12,
    avg_quality_score: 54.3,
  },
  whatsapp: {
    total: 6,
    replied: 2,
    converted: 1,
    not_interested: 1,
    by_stage: [
      slice('NEW', 3),
      slice('REPLIED', 1),
      slice('CONVERTED', 1),
      slice('NOT_INTERESTED', 1),
    ],
  },
  by_type: [
    {
      entity_type: 'VENUE_LEAD',
      total: 25,
      open: 18,
      won: 5,
      lost: 2,
      conversion_rate: 0.2,
      avg_quality_score: 61.5,
    },
    {
      entity_type: 'HOST_LEAD',
      total: 15,
      open: 10,
      won: 3,
      lost: 2,
      conversion_rate: null,
      avg_quality_score: null,
    },
  ],
  trend_bucket: 'WEEK',
  trend: [
    {
      period: '2026-11-30',
      total: 22,
      won: 5,
      // A type a newer server adds is drawn muted and named as it is.
      by_type: [
        { entity_type: 'VENUE_LEAD', count: 15 },
        { entity_type: 'PARTNER_LEAD', count: 7 },
      ],
    },
  ],
  stages: [
    { name: 'New', tone: 'INFO', outcome: 'OPEN', count: 20 },
    { name: 'Archived', tone: 'SPARKLE', outcome: 'OPEN', count: 2 },
  ],
  priorities: [slice('High', 7), slice('__none', 13)],
  sources: [slice('Instagram', 22), slice('__other', 18)],
  cities: [slice('Pune', 30)],
  quality_bands: [slice('B4', 6), slice('UNSCORED', 10)],
  follow_ups: [slice('OVERDUE', 3), slice('NONE', 14)],
  ages: [slice('D0_7', 12)],
  contact: { with_phone: 30, with_email: 10, with_instagram: 20, with_website: 0 },
  owners: [{ id: 'u-asha', name: 'Asha Rao', total: 20, open: 14, won: 4, overdue: 2 }],
  generated_at: '2026-12-05T09:30:00.000Z',
  ...over,
});

type Handler = (vars: Record<string, unknown>) => unknown;
let answer: Handler;
let options: () => unknown;
const serve = () =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    if (doc === CrmAppLeadsDashboardDocument) return { crmLeadsDashboard: await answer(vars) };
    if (doc === CrmAppLeadsDashboardOptionsDocument) return options();
    if (doc === CrmAppDashboardLayoutDocument) return { myDashboardLayout: null };
    if (doc === CrmAppSaveDashboardLayoutDocument)
      return { saveDashboardLayout: { items: vars.items } };
    if (doc === CrmAppAssignableUsersDocument) return { crmAssignableUsers: [] };
    throw new Error('unexpected document');
  });
const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));
const dashCalls = () => request.mock.calls.filter(([doc]) => doc === CrmAppLeadsDashboardDocument);
const lastInput = () => dashCalls().at(-1)?.[1].input;

beforeEach(() => {
  jest.clearAllMocks();
  (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
  answer = () => dashboard();
  options = () => ({ crmLeadConfig: { lead_sources: ['Instagram'], priorities: ['High', 'Low'] } });
  serve();
});

describe('the Leads Dashboard', () => {
  it('shows the portal’s tiles and every section, counted by the server', async () => {
    renderWithTheme(<LeadsDashboardScreen />);
    expect(await screen.findByTestId('funnel-tile-grandTotal')).toHaveProp(
      'aria-label',
      'Total leads: 46. Every lead type plus the WhatsApp leads, added together.',
    );
    expect(screen.getByTestId('funnel-tile-whatsapp')).toHaveProp(
      'aria-label',
      'WhatsApp leads: 6',
    );
    expect(screen.getByTestId('funnel-tile-conversion')).toHaveProp(
      'aria-label',
      'Conversion: 20%',
    );
    expect(lastInput()).toMatchObject({ entity_type: null, priority: null });

    expect(screen.getByText('A bar per week, from Monday')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^.+: 22\. Won since: 5$/)).toBeOnTheScreen();
    expect(within(screen.getByTestId('dash-trend')).getByText('PARTNER_LEAD')).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('dash-by-type')).getByLabelText('WhatsApp leads: 6'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Archived: 2')).toBeOnTheScreen();
    expect(screen.getByLabelText('Not set: 13')).toBeOnTheScreen();
    expect(screen.getByLabelText('Others: 18')).toBeOnTheScreen();
    expect(screen.getByLabelText('Not scored: 10')).toBeOnTheScreen();
    expect(screen.getByLabelText('No follow-up date: 14')).toBeOnTheScreen();
    expect(screen.getByLabelText('0–7 days: 12')).toBeOnTheScreen();
    expect(screen.getByLabelText('With a phone number: 30 of 40 (75%)')).toBeOnTheScreen();
    expect(screen.getByText('30 of 40 (75%)')).toBeOnTheScreen();
    expect(screen.getByTestId('dash-whatsapp-replied')).toHaveTextContent('2 have replied');
    expect(screen.getByTestId('dash-types-table-HOST_LEAD')).toHaveProp(
      'aria-label',
      'Host leads. Leads: 15. Open: 10. Won: 3. Lost: 2. Conversion: Not enough data. Avg score: Not enough data',
    );
    expect(screen.getByTestId('dash-types-table-VENUE_LEAD')).toHaveProp(
      'aria-label',
      'Venue leads. Leads: 25. Open: 18. Won: 5. Lost: 2. Conversion: 20%. Avg score: 61.5',
    );
    expect(screen.getByTestId('dash-owners-u-asha')).toHaveProp(
      'aria-label',
      'Asha Rao. Leads: 20. Open: 14. Won: 4. Overdue: 2',
    );
    expect(screen.getByTestId('dash-updated')).toHaveTextContent(/^Updated /);
  });

  it('asks for one lead type with the priority picked, and says why WhatsApp leads are left out', async () => {
    renderWithTheme(<LeadsDashboardScreen />);
    await screen.findByTestId('funnel-tile-grandTotal');
    answer = () =>
      dashboard({ entity_type: 'HOST_LEAD', grand_total: 15, whatsapp: null, owners: [] });
    await press('dash-type-HOST_LEAD');
    expect(await screen.findByTestId('dash-whatsapp-left-out')).toBeOnTheScreen();
    expect(screen.queryByTestId('funnel-tile-whatsapp')).toBeNull();
    expect(screen.getByTestId('dash-owners-empty')).toHaveTextContent(
      'No lead is assigned to anyone yet.',
    );
    expect(lastInput()).toMatchObject({ entity_type: 'HOST_LEAD' });

    await press('dash-filters');
    await press('funnel-filter-priority');
    await press('funnel-filter-priority-High');
    await press('funnel-filters-apply');
    expect(lastInput()).toMatchObject({ entity_type: 'HOST_LEAD', priority: 'High' });
    expect(screen.getByTestId('dash-filters')).toHaveProp('aria-label', 'Filters, 1 on');
    expect(screen.queryByTestId('funnel-settings')).toBeNull();
  });

  it('offers no source or priority to pick when the lists cannot be read, and still shows the dashboard', async () => {
    options = () => {
      throw new Error('offline');
    };
    renderWithTheme(<LeadsDashboardScreen />);
    await screen.findByTestId('funnel-tile-grandTotal');
    await press('dash-filters');
    await press('funnel-filter-priority');
    expect(screen.queryByTestId('funnel-filter-priority-High')).toBeNull();
    await press('funnel-filters-sheet-close');
    expect(screen.getByTestId('dash-filters')).toHaveProp('aria-label', 'Filters');
  });

  it('gives every contact share as 0% when only WhatsApp leads are counted', async () => {
    answer = () => dashboard({ totals: { ...dashboard().totals, total: 0 } });
    renderWithTheme(<LeadsDashboardScreen />);
    expect(await screen.findByLabelText('With a phone number: 30 of 0 (0%)')).toBeOnTheScreen();
  });

  it('says so when no lead matches, instead of drawing empty sections', async () => {
    answer = () => dashboard({ grand_total: 0 });
    renderWithTheme(<LeadsDashboardScreen />);
    expect(await screen.findByTestId('dash-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('funnel-tile-grandTotal')).toBeNull();
  });

  it('says a failed read failed and reads again on retry, and keeps the numbers when a refresh fails', async () => {
    answer = () => {
      throw new ApiError('Server down', 500);
    };
    renderWithTheme(<LeadsDashboardScreen />);
    expect(await screen.findByText('Server down')).toBeOnTheScreen();
    answer = () => dashboard();
    await press('state-retry');
    expect(await screen.findByTestId('funnel-tile-grandTotal')).toBeOnTheScreen();

    answer = () => {
      throw new ApiError('Network lost', 0);
    };
    await act(async () => screen.getByTestId('dash-scroll').props.refreshControl.props.onRefresh());
    expect(
      within(await screen.findByTestId('dash-error')).getByText('Network lost'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('funnel-tile-grandTotal')).toBeOnTheScreen();
  });

  it('shares the numbers on screen as a CSV, tables included', async () => {
    renderWithTheme(<LeadsDashboardScreen />);
    await screen.findByTestId('funnel-tile-grandTotal');
    await press('dashboard-share');
    const [uri, text] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0];
    expect(uri).toBe('file:///cache/crm-leads-dashboard.csv');
    const lines = String(text).split('\r\n');
    expect(lines).toContain('All lead types,Leads Dashboard,Total leads,,46');
    expect(lines).toContain('All lead types,Lead sources,Instagram,,22');
    expect(lines).toContain('All lead types,Leads by owner,Asha Rao,Overdue,2');
    expect(lines).toContain('All lead types,Leads by type,Venue leads,Lost,2');
  });

  it('moves a section and saves the arrangement under the portal’s Leads Dashboard', async () => {
    renderWithTheme(<LeadsDashboardScreen />);
    await screen.findByTestId('funnel-tile-grandTotal');
    await press('dashboard-customise');
    expect(screen.getByTestId('dashboard-earlier-tiles')).toBeDisabled();
    await press('dashboard-earlier-trend');
    await press('dashboard-save');
    const save = request.mock.calls.find(([doc]) => doc === CrmAppSaveDashboardLayoutDocument);
    expect(save?.[1].dashboard_id).toBe('crm.leads');
    expect(
      save?.[1].items.find((item: { widget_id: string }) => item.widget_id === 'trend').y,
    ).toBe(0);
  });
});
