import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import { CrmAppAssignableUsersDocument } from '@/graphql/leadEditor';
import {
  CrmAppFunnelSourcesDocument,
  CrmAppLeadFunnelDocument,
  CrmAppLeadFunnelInsightsDocument,
} from '@/graphql/leadFunnel';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { ApiError } from '@/utils/errors';
import { LeadsFunnelScreen } from '../leads-funnel/LeadsFunnelScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn() };
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav }));

/** CRM › Leads › CRM Leads Funnel: the funnel per type and filters, its states, and the AI insights. */

const request = gqlRequest as jest.Mock;
const step = (id: string, name: string, over: object = {}) => ({
  id,
  name,
  tone: 'PRIMARY',
  phase: 'MARKETING',
  outcome: 'OPEN',
  probability: 20,
  target_days: 7,
  current: 3,
  reached: 10,
  conversion_from_previous: null,
  conversion_from_top: 1,
  drop_off: 2,
  lost_here: 0,
  stale: 0,
  avg_days_in_stage: 2.4,
  ...over,
});
const typeRow = (entity_type: string, leads: number, over: object = {}) => ({
  entity_type,
  leads,
  open: 2,
  won: 1,
  lost: 0,
  conversion_rate: 0.25,
  truncated: false,
  ...over,
});
const funnel = (over: object = {}) => ({
  entity_type: null,
  bottleneck: 'Qualified',
  truncated: false,
  generated_at: '2026-12-01T10:00:00.000Z',
  stages: [
    step('s1', 'New'),
    step('s2', 'Qualified', {
      phase: 'SALES',
      tone: 'INFO',
      reached: 5,
      current: 2,
      conversion_from_previous: 0.5,
      stale: 2,
      lost_here: 1,
    }),
    step('s3', 'Won', {
      phase: 'SALES',
      tone: 'SUCCESS',
      outcome: 'WON',
      probability: 100,
      reached: 2,
      current: 2,
      conversion_from_previous: 0.4,
      avg_days_in_stage: null,
    }),
  ],
  lost: [{ name: 'Not interested', tone: 'ERROR', count: 1 }],
  totals: {
    leads: 10,
    open: 5,
    won: 2,
    lost: 1,
    unstaged: 0,
    stale: 2,
    win_rate: 0.6667,
    conversion_rate: 0.2,
    expected_wins: 1.25,
    avg_days_to_win: 12.6,
  },
  by_type: [typeRow('VENUE_LEAD', 6), typeRow('HOST_LEAD', 4)],
  ...over,
});
const INSIGHT = {
  summary: 'Most leads stall after Qualified.',
  bottleneck: 'Qualified',
  risks: ['Two leads are stale'],
  generated_at: '2026-12-01T11:00:00.000Z',
  actions: [
    {
      title: 'Call stale leads',
      detail: 'Both are past 7 days.',
      stage: 'Qualified',
      priority: 'HIGH',
    },
  ],
};

type Handler = (vars: Record<string, unknown>) => unknown;
let answer: Handler;
let insight: Handler;
const serve = () =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    if (doc === CrmAppLeadFunnelDocument) return { crmLeadFunnel: await answer(vars) };
    if (doc === CrmAppFunnelSourcesDocument)
      return { crmLeadConfig: { lead_sources: ['Instagram', 'Referral'] } };
    if (doc === CrmAppLeadFunnelInsightsDocument)
      return { crmLeadFunnelInsights: await insight(vars) };
    if (doc === CrmAppAssignableUsersDocument)
      return { crmAssignableUsers: [{ id: 'u1', name: 'Asha', email: 'asha@duncit.com' }] };
    throw new Error('unexpected document');
  });
/** Let a read that is already on its way land before the test ends. */
const settle = () => act(async () => undefined);
const funnelCalls = () => request.mock.calls.filter(([doc]) => doc === CrmAppLeadFunnelDocument);
const lastInput = () => funnelCalls().at(-1)?.[1].input;

beforeEach(() => {
  jest.clearAllMocks();
  answer = () => funnel();
  insight = () => INSIGHT;
  serve();
});

describe('the funnel', () => {
  it('reads every type folded together and shows tiles, steps, stage cards, lost leads and each type', async () => {
    renderWithTheme(<LeadsFunnelScreen />);
    expect(await screen.findByTestId('funnel-tile-leads')).toHaveProp('aria-label', 'Leads: 10');
    expect(
      screen.getByText(
        'How far leads get through each stage, where they wait too long and where they are lost.',
      ),
    ).toBeOnTheScreen();
    expect(lastInput()).toEqual({
      entity_type: null,
      from: null,
      to: null,
      lead_source: null,
      city: null,
      assigned_user_id: null,
    });
    expect(screen.getByTestId('funnel-tile-winRate')).toHaveProp(
      'aria-label',
      'Win rate: 67%. Won out of every lead that closed, won or lost.',
    );
    expect(
      within(screen.getByTestId('funnel-tile-avgDaysToWin')).getByText('13 days'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('funnel-step-s2')).toHaveProp(
      'aria-label',
      'Qualified: 5 leads reached this stage, 2 are here now.',
    );
    expect(screen.queryByTestId('funnel-conversion-s1')).toBeNull();
    expect(
      within(screen.getByTestId('funnel-conversion-s2')).getByText('50% from the stage before'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('funnel-bottleneck-s2')).toBeOnTheScreen();
    expect(within(screen.getByTestId('funnel-stale-s2')).getByText('2 stale')).toBeOnTheScreen();
    expect(within(screen.getByTestId('funnel-lost-s2')).getByText('1 lost here')).toBeOnTheScreen();
    expect(screen.queryByTestId('funnel-stale-s1')).toBeNull();
    // Marketing first, then Sales bracketing the last two steps.
    expect(within(screen.getByTestId('funnel-phase-0')).getByText('Marketing')).toBeOnTheScreen();
    expect(within(screen.getByTestId('funnel-phase-1')).getByText('Sales')).toBeOnTheScreen();
    const won = within(screen.getByTestId('funnel-stage-card-s3'));
    // Its name and its outcome badge.
    expect(won.getAllByText('Won')).toHaveLength(2);
    expect(won.getByTestId('stat-avgDays')).toHaveProp('aria-label', 'Avg days: Not enough data');
    expect(won.getByTestId('stat-winChance')).toHaveProp('aria-label', 'Win chance: 100%');
    expect(screen.getByTestId('funnel-lost-Not interested')).toHaveProp(
      'aria-label',
      'Not interested: 1 lead',
    );
    expect(
      within(screen.getByTestId('funnel-type-row-HOST_LEAD')).getByText('25%'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('funnel-truncated')).toBeNull();
    expect(screen.queryByTestId('funnel-unstaged')).toBeNull();
  });

  it('reads one type when it is picked, without the by-type summary', async () => {
    renderWithTheme(<LeadsFunnelScreen />);
    await screen.findByTestId('funnel-by-type');
    fireEvent.press(screen.getByTestId('funnel-type-HOST_LEAD'));
    await waitFor(() => expect(lastInput()).toMatchObject({ entity_type: 'HOST_LEAD' }));
    expect(await screen.findByTestId('funnel-tile-leads')).toBeOnTheScreen();
    expect(screen.queryByTestId('funnel-by-type')).toBeNull();
  });

  it('says no leads match, with what to do, instead of an empty funnel', async () => {
    answer = () => funnel({ totals: { ...funnel().totals, leads: 0 }, stages: [] });
    renderWithTheme(<LeadsFunnelScreen />);
    expect(await screen.findByText('No leads match these filters yet.')).toBeOnTheScreen();
    expect(
      screen.getByText('Add leads, or widen the dates and filters, to see the funnel.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('funnel-chart')).toBeNull();
  });

  it('badges a step only for what applies to it, and says when a conversion cannot be worked out', async () => {
    answer = () =>
      funnel({
        bottleneck: 'Won',
        lost: [],
        stages: [
          step('s1', 'New', { stale: 1 }),
          step('s2', 'Qualified', { phase: 'SALES', lost_here: 2, conversion_from_previous: null }),
          step('s3', 'Won', { phase: 'SALES', outcome: 'WON', conversion_from_previous: 0.5 }),
        ],
      });
    renderWithTheme(<LeadsFunnelScreen />);
    expect(await screen.findByTestId('funnel-stale-s1')).toBeOnTheScreen();
    expect(screen.queryByTestId('funnel-bottleneck-s1')).toBeNull();
    expect(screen.queryByTestId('funnel-lost-s1')).toBeNull();
    expect(screen.getByTestId('funnel-lost-s2')).toBeOnTheScreen();
    expect(screen.queryByTestId('funnel-stale-s2')).toBeNull();
    expect(
      within(screen.getByTestId('funnel-conversion-s2')).getByText('Not enough data'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('funnel-bottleneck-s3')).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('funnel-conversion-s3')).getByText('50% from the stage before'),
    ).toBeOnTheScreen();
    expect(within(screen.getByTestId('funnel-lost')).getByText('No lost leads.')).toBeOnTheScreen();
  });

  it('warns when the funnel read only the newest leads, and when statuses are no longer stages', async () => {
    answer = () =>
      funnel({
        truncated: true,
        totals: { ...funnel().totals, unstaged: 3 },
        by_type: [typeRow('VENUE_LEAD', 50000, { truncated: true }), typeRow('HOST_LEAD', 4)],
      });
    renderWithTheme(<LeadsFunnelScreen />);
    const truncated = within(await screen.findByTestId('funnel-truncated'));
    expect(truncated.getByText(/newest 50000 leads of each type/)).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('funnel-unstaged')).getByText(
        '3 leads have a status that is no longer a stage, so they are not drawn.',
      ),
    ).toBeOnTheScreen();
  });

  it('says a failed read failed, and reads again on retry', async () => {
    answer = () => {
      throw new ApiError('Server down', 500);
    };
    renderWithTheme(<LeadsFunnelScreen />);
    expect(await screen.findByText('Server down')).toBeOnTheScreen();
    answer = () => funnel();
    fireEvent.press(screen.getByTestId('state-retry'));
    expect(await screen.findByTestId('funnel-tile-leads')).toBeOnTheScreen();
  });

  it('keeps the funnel on screen when a pull to refresh fails, saying so', async () => {
    renderWithTheme(<LeadsFunnelScreen />);
    await screen.findByTestId('funnel-tile-leads');
    answer = () => {
      throw new ApiError('Network lost', 0);
    };
    await act(async () =>
      screen.getByTestId('funnel-scroll').props.refreshControl.props.onRefresh(),
    );
    expect(
      within(await screen.findByTestId('funnel-error')).getByText('Network lost'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('funnel-tile-leads')).toBeOnTheScreen();
  });

  it('opens Lead Stages on the type shown, or on the first type from All', async () => {
    renderWithTheme(<LeadsFunnelScreen />);
    await screen.findByTestId('funnel-tile-leads');
    fireEvent.press(screen.getByTestId('funnel-settings'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('LeadStages', undefined);
    fireEvent.press(screen.getByTestId('funnel-type-ECOMM_LEAD'));
    fireEvent.press(screen.getByTestId('funnel-settings'));
    expect(mockNav.navigate).toHaveBeenLastCalledWith('LeadStages', { leadType: 'ECOMM_LEAD' });
    await settle();
  });
});

describe('filters', () => {
  const open = DateTimePickerAndroid.open as jest.Mock;
  // The picker answers asynchronously; let each pick land before the next step.
  const pickDay = async (testID: string, day: Date) => {
    open.mockImplementationOnce(({ onChange }) => onChange({ type: 'set' }, day));
    await act(async () => {
      fireEvent.press(screen.getByTestId(testID));
    });
  };

  it('sends the dates as whole days, the source, the city and the assignee, then clears them', async () => {
    renderWithTheme(<LeadsFunnelScreen />);
    await screen.findByTestId('funnel-tile-leads');
    fireEvent.press(screen.getByTestId('funnel-filters'));
    await pickDay('funnel-filter-from', new Date(2026, 10, 3, 18));
    await pickDay('funnel-filter-to', new Date(2026, 11, 1, 9));
    fireEvent.press(screen.getByTestId('funnel-filter-source'));
    fireEvent.press(screen.getByTestId('funnel-filter-source-Referral'));
    fireEvent.changeText(screen.getByTestId('funnel-filter-city'), ' Pune ');
    fireEvent.press(screen.getByTestId('funnel-filter-assignee'));
    fireEvent.press(await screen.findByTestId('funnel-filter-assignee-u1'));
    fireEvent.press(screen.getByTestId('funnel-filters-apply'));
    await waitFor(() =>
      expect(lastInput()).toEqual({
        entity_type: null,
        from: '2026-11-03',
        to: '2026-12-01',
        lead_source: 'Referral',
        city: 'Pune',
        assigned_user_id: 'u1',
      }),
    );
    expect(screen.getByTestId('funnel-filters')).toHaveProp('aria-label', 'Filters, 5 on');

    fireEvent.press(screen.getByTestId('funnel-filters'));
    fireEvent.press(screen.getByTestId('funnel-filters-clear'));
    await waitFor(() =>
      expect(lastInput()).toMatchObject({ from: null, city: null, assigned_user_id: null }),
    );
    expect(screen.getByTestId('funnel-filters')).toHaveProp('aria-label', 'Filters');
    await settle();
  });

  it('refuses a start day after the end day and sends nothing', async () => {
    renderWithTheme(<LeadsFunnelScreen />);
    await screen.findByTestId('funnel-tile-leads');
    const sent = funnelCalls().length;
    fireEvent.press(screen.getByTestId('funnel-filters'));
    await pickDay('funnel-filter-to', new Date(2026, 10, 3));
    await pickDay('funnel-filter-from', new Date(2026, 10, 9));
    fireEvent.press(screen.getByTestId('funnel-filters-apply'));
    expect(
      await screen.findByText('The start date must be on or before the end date.'),
    ).toBeOnTheScreen();
    expect(funnelCalls()).toHaveLength(sent);
  });

  it('lets a picked assignee be taken off again before Apply', async () => {
    renderWithTheme(<LeadsFunnelScreen />);
    await screen.findByTestId('funnel-tile-leads');
    fireEvent.press(screen.getByTestId('funnel-filters'));
    fireEvent.press(screen.getByTestId('funnel-filter-assignee'));
    fireEvent.press(await screen.findByTestId('funnel-filter-assignee-u1'));
    fireEvent.press(screen.getByTestId('funnel-filter-assignee'));
    fireEvent.press(screen.getByTestId('funnel-filter-assignee-none'));
    fireEvent.changeText(screen.getByTestId('funnel-filter-city'), 'Pune');
    fireEvent.press(screen.getByTestId('funnel-filters-apply'));
    await waitFor(() =>
      expect(lastInput()).toMatchObject({ city: 'Pune', assigned_user_id: null }),
    );
    expect(screen.getByTestId('funnel-filters')).toHaveProp('aria-label', 'Filters, 1 on');
    await settle();
  });

  it('keeps the filters in use when the sheet is closed without Apply', async () => {
    renderWithTheme(<LeadsFunnelScreen />);
    await screen.findByTestId('funnel-tile-leads');
    const sent = funnelCalls().length;
    fireEvent.press(screen.getByTestId('funnel-filters'));
    fireEvent.changeText(screen.getByTestId('funnel-filter-city'), 'Goa');
    fireEvent.press(screen.getByTestId('funnel-filters-sheet-close'));
    fireEvent.press(screen.getByTestId('funnel-filters'));
    expect(screen.getByTestId('funnel-filter-city')).toHaveProp('value', '');
    expect(funnelCalls()).toHaveLength(sent);
  });
});

describe('AI insights', () => {
  it('asks with the funnel’s filters and shows the summary, bottleneck, actions, risks and disclaimer', async () => {
    let resolve: (value: typeof INSIGHT) => void = () => undefined;
    insight = () => new Promise((r) => (resolve = r));
    renderWithTheme(<LeadsFunnelScreen />);
    fireEvent.press(await screen.findByTestId('funnel-ai-ask'));
    expect(await screen.findByTestId('funnel-ai-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('funnel-ai-ask')).toBeNull();
    await act(async () => resolve(INSIGHT));
    expect(screen.getByText('Most leads stall after Qualified.')).toBeOnTheScreen();
    expect(screen.getByTestId('funnel-insight-bottleneck')).toHaveTextContent(
      'Bottleneck: Qualified',
    );
    const action = within(screen.getByTestId('funnel-action-0'));
    expect(action.getByText('High')).toBeOnTheScreen();
    expect(action.getByText('Call stale leads')).toBeOnTheScreen();
    expect(screen.getByTestId('funnel-risk-0')).toHaveTextContent('Two leads are stale');
    expect(
      screen.getByText('AI can be wrong. Check the numbers before you act on it.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('funnel-ai-ask')).toHaveProp('aria-label', 'Ask again');
    const [, vars] = request.mock.calls.find(([doc]) => doc === CrmAppLeadFunnelInsightsDocument);
    expect(vars).toEqual({ input: lastInput() });
  });

  it('leaves out an empty bottleneck, actions and risks', async () => {
    insight = () => ({ ...INSIGHT, bottleneck: null, actions: [], risks: [] });
    renderWithTheme(<LeadsFunnelScreen />);
    fireEvent.press(await screen.findByTestId('funnel-ai-ask'));
    expect(await screen.findByTestId('funnel-insight')).toBeOnTheScreen();
    expect(screen.queryByTestId('funnel-insight-bottleneck')).toBeNull();
    expect(screen.queryByText('Next actions')).toBeNull();
    expect(screen.queryByText('Watch out for')).toBeNull();
  });

  it('says the insights failed, with the server’s reason or the generic one', async () => {
    insight = () => {
      throw new ApiError('AI usage limit reached', 429);
    };
    renderWithTheme(<LeadsFunnelScreen />);
    fireEvent.press(await screen.findByTestId('funnel-ai-ask'));
    expect(
      within(await screen.findByTestId('funnel-ai-error')).getByText('AI usage limit reached'),
    ).toBeOnTheScreen();
    insight = () => {
      throw new Error('');
    };
    fireEvent.press(screen.getByTestId('funnel-ai-ask'));
    await waitFor(() =>
      expect(
        within(screen.getByTestId('funnel-ai-error')).getByText(
          'The AI insights could not be made.',
        ),
      ).toBeOnTheScreen(),
    );
  });

  it('drops a failure that comes back after the filters changed', async () => {
    renderWithTheme(<LeadsFunnelScreen />);
    let fail: (error: Error) => void = () => undefined;
    insight = () => new Promise((_, reject) => (fail = reject));
    fireEvent.press(await screen.findByTestId('funnel-ai-ask'));
    expect(await screen.findByTestId('funnel-ai-loading')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('funnel-type-HOST_LEAD'));
    await waitFor(() => expect(lastInput()).toMatchObject({ entity_type: 'HOST_LEAD' }));
    await act(async () => fail(new ApiError('Too late', 500)));
    expect(screen.queryByTestId('funnel-ai-error')).toBeNull();
    expect(await screen.findByTestId('funnel-ai-ask')).toHaveProp('aria-label', 'Get AI insights');
  });

  it('drops the answer when the filters change, and an answer to filters no longer shown', async () => {
    renderWithTheme(<LeadsFunnelScreen />);
    fireEvent.press(await screen.findByTestId('funnel-ai-ask'));
    expect(await screen.findByTestId('funnel-insight')).toBeOnTheScreen();
    let resolve: (value: typeof INSIGHT) => void = () => undefined;
    insight = () => new Promise((r) => (resolve = r));
    fireEvent.press(screen.getByTestId('funnel-ai-ask'));
    fireEvent.press(screen.getByTestId('funnel-filters'));
    fireEvent.changeText(screen.getByTestId('funnel-filter-city'), 'Goa');
    fireEvent.press(screen.getByTestId('funnel-filters-apply'));
    await waitFor(() => expect(lastInput()).toMatchObject({ city: 'Goa' }));
    await act(async () => resolve(INSIGHT));
    expect(screen.queryByTestId('funnel-insight')).toBeNull();
    expect(screen.getByTestId('funnel-ai-ask')).toHaveProp('aria-label', 'Get AI insights');
  });
});
