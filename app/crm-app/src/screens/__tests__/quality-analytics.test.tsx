import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { CrmAppQualityAnalyticsDocument } from '@/graphql/leadQuality';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { QualityAnalyticsScreen } from '../quality-analytics/QualityAnalyticsScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn() };
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav }));

const request = gqlRequest as jest.Mock;
const typeStats = (entity_type: string, over: object = {}) => ({
  entity_type,
  total: 4,
  scored: 3,
  average_score: 72.46,
  qualified: 2,
  not_qualified: 1,
  pending_verification: 1,
  failed_gate_leads: 0,
  pending_items: 5,
  classifications: [{ key: 'hot', label: 'Hot', count: 2 }],
  distribution: [{ key: '70', label: '70–100', count: 2 }],
  ...over,
});
const ANALYTICS = {
  generated_at: '2026-11-25T10:00:00.000Z',
  duplicate_leads: 3,
  by_type: [
    typeStats('VENUE_LEAD'),
    typeStats('HOST_LEAD', { distribution: [{ key: '70', label: '70–100', count: 1 }] }),
  ],
  top_leads: [
    {
      entity_type: 'HOST_LEAD',
      id: 'h1',
      name: 'Run Club',
      city: 'Pune',
      score: 64,
      classification_label: 'Warm',
      qualification: 'PENDING_VERIFICATION',
    },
    {
      entity_type: 'VENUE_LEAD',
      id: 'v1',
      name: 'Smash Arena',
      city: 'Pune',
      score: 91,
      classification_label: 'Hot',
      qualification: 'QUALIFIED',
    },
  ],
  cities: [
    { city: 'Pune', leads: 3, average_score: 77.5, qualified: 1 },
    { city: 'Mumbai', leads: 0, average_score: null, qualified: 0 },
  ],
  trend: [
    { week: '2026-W45', leads: 2, average_score: 70 },
    { week: '2026-W46', leads: 0, average_score: null },
    { week: '2026-W47', leads: 4, average_score: 82.5 },
  ],
  conversion: [
    { classification: 'hot', label: 'Hot', leads: 3, won: 1, conversion_rate: 33.333 },
    { classification: 'cold', label: 'Cold', leads: 0, won: 0, conversion_rate: null },
  ],
  origins: [{ origin: 'RESEARCH', leads: 2, average_score: 80, qualified: 1 }],
  missing_evidence: [{ entity_type: 'VENUE_LEAD', criterion: 'Website live', leads: 2 }],
  research_queue: [
    { key: 'NEW', label: 'raw new', count: 4, average_score: 55 },
    { key: 'ADDED', label: 'raw added', count: 0, average_score: null },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
  request.mockResolvedValue({ crmLeadQualityAnalytics: ANALYTICS });
});

describe('QualityAnalyticsScreen', () => {
  it('shows every lead type with its average score and qualification counts', async () => {
    renderWithTheme(<QualityAnalyticsScreen />);
    expect(await screen.findByTestId('type-card-VENUE_LEAD')).toBeOnTheScreen();
    expect(request.mock.calls[0]?.[0]).toBe(CrmAppQualityAnalyticsDocument);
    expect(request.mock.calls[0]?.[1]).toEqual({ entity_type: null });
    expect(screen.getAllByLabelText('Average score: 72.5')).toHaveLength(2);
    expect(screen.getAllByText('3 of 4 scored')).toHaveLength(2);
    expect(screen.getByTestId('stat-VENUE_LEAD-pending-items')).toHaveProp(
      'aria-label',
      'Items to verify: 5',
    );
  });

  it('adds score buckets across types, lists top leads highest first, and opens one', async () => {
    renderWithTheme(<QualityAnalyticsScreen />);
    expect(await screen.findByLabelText('70–100: 3')).toBeOnTheScreen();
    expect(screen.getByText('Smash Arena')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('top-leads-VENUE_LEAD:v1'));
    expect(mockNav.navigate).toHaveBeenCalledWith('LeadDetail', { kind: 'VENUE_LEAD', id: 'v1' });
    // The top lead's qualification is worded, never the raw enum.
    expect(screen.getByText(/Warm · Pending verification/)).toBeOnTheScreen();
    // Every status is listed, in words, and so is its average.
    const queued = within(screen.getByTestId('research-queue-NEW'));
    expect(queued.getByText('New')).toBeOnTheScreen();
    expect(queued.getByText('New: average score 55')).toBeOnTheScreen();
    const added = within(screen.getByTestId('research-queue-ADDED'));
    expect(added.getByText('Added: average score —')).toBeOnTheScreen();
    expect(added.getByText('0')).toBeOnTheScreen();
    expect(screen.queryByText(/raw/)).toBeNull();
    expect(screen.getByTestId('stat-duplicate-leads')).toHaveProp(
      'aria-label',
      'Duplicate CRM leads: 3',
    );
    expect(screen.getByText('Website live')).toBeOnTheScreen();
  });

  it('shows the qualified rate per city and conversion to one decimal, a dash when there is none', async () => {
    renderWithTheme(<QualityAnalyticsScreen />);
    const pune = within(await screen.findByTestId('cities-Pune'));
    expect(pune.getByText('Qualified rate: 33%')).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('cities-Mumbai')).getByText('Qualified rate: —'),
    ).toBeOnTheScreen();
    expect(within(screen.getByTestId('conversion-hot')).getByText('33.3%')).toBeOnTheScreen();
    expect(within(screen.getByTestId('conversion-cold')).getByText('—')).toBeOnTheScreen();
  });

  it('searches, sorts and filters a table in memory, and shows ten rows at a time', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      ...ANALYTICS.top_leads[0],
      id: `m${i}`,
      name: `Lead ${String(i).padStart(2, '0')}`,
      score: 50 + i,
    }));
    request.mockResolvedValue({
      crmLeadQualityAnalytics: { ...ANALYTICS, top_leads: [...many, ...ANALYTICS.top_leads] },
    });
    renderWithTheme(<QualityAnalyticsScreen />);
    const table = within(await screen.findByTestId('top-leads'));
    expect(table.getAllByText(/\/100$/)).toHaveLength(10);
    // Highest first: the last two of fourteen wait behind "Load more".
    expect(table.queryByText('Lead 00')).toBeNull();
    fireEvent.press(table.getByTestId('top-leads-table-more'));
    expect(table.getByText('Lead 00')).toBeOnTheScreen();
    fireEvent.press(table.getByTestId('top-leads-table-sort'));
    fireEvent.press(screen.getByTestId('top-leads-table-sort-sheet-name'));
    expect(table.getAllByText(/^(Lead \d|Run|Smash)/)[0]).toHaveTextContent('Lead 00');
    fireEvent.press(screen.getByTestId('top-leads-table-sort-sheet-close'));
    fireEvent.press(table.getByTestId('top-leads-table-filters'));
    fireEvent.press(screen.getByTestId('top-leads-table-filter-entity_type-VENUE_LEAD'));
    await act(async () => fireEvent.press(screen.getByTestId('top-leads-table-filter-apply')));
    expect(table.getAllByText(/\/100$/)).toHaveLength(1);
    fireEvent.press(table.getByTestId('top-leads-table-active-clear'));
    fireEvent.changeText(table.getByTestId('top-leads-table-search'), 'nobody');
    expect(table.getByText('No scored leads yet.')).toBeOnTheScreen();
  });

  it('draws the weekly average as a line that breaks where a week has no score, and reads a tapped week', async () => {
    renderWithTheme(<QualityAnalyticsScreen />);
    const trend = within(await screen.findByTestId('chart-trend'));
    const plot = trend.getByTestId('trend-plot');
    expect(plot).toHaveProp('aria-label', expect.stringContaining('average 82.5 from 4 leads'));
    fireEvent(plot, 'layout', { nativeEvent: { layout: { width: 342, height: 180 } } });
    // Two weeks with a score and an empty one between them: two pieces, never a line across.
    expect(trend.getAllByTestId('trend-line')).toHaveLength(2);
    expect(trend.getByTestId('trend-week')).toHaveTextContent(/4 leads, average score 82\.5/);
    fireEvent.press(plot, { nativeEvent: { locationX: 30 } });
    expect(trend.getByTestId('trend-week')).toHaveTextContent(/2 leads, average score 70/);
    fireEvent.press(plot, { nativeEvent: { locationX: 180 } });
    expect(trend.getByTestId('trend-week')).toHaveTextContent(/0 leads, average score —/);
    // Beyond the edge is the edge's week.
    fireEvent.press(plot, { nativeEvent: { locationX: 9999 } });
    expect(trend.getByTestId('trend-week')).toHaveTextContent(/4 leads/);
  });

  it('switches a chart to the table of its numbers and back, and says when there is no trend', async () => {
    request.mockResolvedValue({ crmLeadQualityAnalytics: { ...ANALYTICS, trend: [] } });
    renderWithTheme(<QualityAnalyticsScreen />);
    const chart = within(await screen.findByTestId('chart-distribution'));
    fireEvent.press(chart.getByTestId('chart-distribution-toggle'));
    expect(chart.getByTestId('chart-distribution-row-70')).toBeOnTheScreen();
    expect(chart.queryByLabelText('70–100: 3')).toBeNull();
    fireEvent.press(chart.getByText('Show chart'));
    expect(chart.getByLabelText('70–100: 3')).toBeOnTheScreen();
    const trend = within(screen.getByTestId('chart-trend'));
    expect(trend.getByText('No leads were scored in the last 12 weeks.')).toBeOnTheScreen();
    fireEvent.press(trend.getByTestId('chart-trend-toggle'));
    expect(trend.getByText('No leads were scored in the last 12 weeks.')).toBeOnTheScreen();
  });

  it('never shows one type’s numbers as another’s: it loads, or says why it could not', async () => {
    renderWithTheme(<QualityAnalyticsScreen />);
    await screen.findByTestId('type-card-VENUE_LEAD');
    let answer: (value: unknown) => void = () => undefined;
    request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    fireEvent.press(screen.getByTestId('analytics-type-HOST_LEAD'));
    expect(screen.queryByTestId('type-card-VENUE_LEAD')).toBeNull();
    expect(screen.getByLabelText('Loading…')).toBeOnTheScreen();
    await act(async () =>
      answer({ crmLeadQualityAnalytics: { ...ANALYTICS, by_type: [typeStats('HOST_LEAD')] } }),
    );
    expect(screen.getByTestId('type-card-HOST_LEAD')).toBeOnTheScreen();
    expect(screen.queryByTestId('type-card-VENUE_LEAD')).toBeNull();
    request.mockRejectedValueOnce(new Error('Access Denied'));
    fireEvent.press(screen.getByTestId('analytics-type-CREATOR_LEAD'));
    expect(await screen.findByText('Access Denied')).toBeOnTheScreen();
    expect(screen.queryByTestId('type-card-HOST_LEAD')).toBeNull();
  });

  it('keeps the numbers shown and says so when a pull down could not read them again', async () => {
    renderWithTheme(<QualityAnalyticsScreen />);
    await screen.findByTestId('type-card-VENUE_LEAD');
    request.mockRejectedValueOnce(new Error('Network down'));
    await act(async () =>
      screen.getByTestId('analytics-scroll').props.refreshControl.props.onRefresh(),
    );
    expect(screen.getByTestId('analytics-error')).toHaveTextContent(/Network down/);
    expect(screen.getByTestId('type-card-VENUE_LEAD')).toBeOnTheScreen();
  });

  it('asks the server for one type when it is picked, and says when it has nothing to analyse', async () => {
    renderWithTheme(<QualityAnalyticsScreen />);
    await screen.findByTestId('type-card-VENUE_LEAD');
    request.mockResolvedValue({
      crmLeadQualityAnalytics: {
        ...ANALYTICS,
        by_type: [typeStats('ECOMM_LEAD', { total: 0 })],
        research_queue: [],
      },
    });
    fireEvent.press(screen.getByTestId('analytics-type-ECOMM_LEAD'));
    expect(await screen.findByTestId('analytics-empty')).toBeOnTheScreen();
    await waitFor(() =>
      expect(request.mock.calls.at(-1)?.[1]).toEqual({ entity_type: 'ECOMM_LEAD' }),
    );
  });

  it('shows why it could not load, and retries', async () => {
    request.mockRejectedValueOnce(new Error('Access Denied'));
    renderWithTheme(<QualityAnalyticsScreen />);
    expect(await screen.findByText('Access Denied')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('state-retry'));
    expect(await screen.findByTestId('type-card-HOST_LEAD')).toBeOnTheScreen();
  });
});
