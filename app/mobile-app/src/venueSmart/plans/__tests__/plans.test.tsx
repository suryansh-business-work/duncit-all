import type { ComponentType } from 'react';
import { Share, Text } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { STUDIO_OPTION_LIST, VENUE_PLAN_GROUPS, VENUE_SMART_FLAGS } from '@duncit/utils';

import { POD_WEB_BASE } from '@/utils/pod-format';
import { renderWithProviders } from '@/utils/test-utils';

import { withVenuePick } from '../../shared/VenuePick';
import { PlanGate, withVenuePlan } from '../PlanGate';
import { VenuePlansScreen } from '../VenuePlansScreen';
import type { VenuePlanStatus } from '../useVenuePlan';

let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));

const BLUE = { id: 'v1', venue_name: 'Cafe Blue', city: 'Lucknow' };
const GREEN = { id: 'v2', venue_name: 'Green Fork', city: 'Pune' };
let mockVenues: Record<string, unknown> = {};
jest.mock('@/hooks/useMyVenues', () => ({ useMyVenues: () => mockVenues }));

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn(), canGoBack: () => true }),
}));

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

const { POS, REPORTS, TABLES } = VENUE_SMART_FLAGS;
const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));

const status = (over: Partial<Record<keyof VenuePlanStatus, unknown>> = {}): VenuePlanStatus =>
  ({
    venue_id: 'v1',
    plan: 'FREE',
    status: 'FREE',
    features: [],
    ends_at: null,
    days_left: null,
    last_plan: null,
    requested_plan: null,
    payment_pending: false,
    ...over,
  }) as unknown as VenuePlanStatus;

const answer = (held: VenuePlanStatus, live: string[] = []) => ({
  venuePlanStatus: held,
  venuePlans: [{ plan: 'SMART', live_features: live }],
});

const pick = (venue: typeof BLUE | null, over: Record<string, unknown> = {}) => {
  mockVenues = {
    venues: venue ? [BLUE, GREEN] : [],
    venue,
    venueId: venue?.id ?? null,
    selectVenue: jest.fn(),
    isLoading: false,
    error: null,
    ...over,
  };
};

beforeEach(() => {
  mockFlags = on(POS, REPORTS);
  mockRequest.mockReset();
  mockNavigate.mockClear();
  pick(BLUE);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Plans', () => {
  it('shows a running plan until when, with its features and the others under their own plan', async () => {
    mockRequest.mockResolvedValue(
      answer(
        status({
          plan: 'SMART',
          status: 'ACTIVE',
          features: [POS, TABLES],
          ends_at: '2027-12-18T06:00:00.000Z',
          days_left: 365,
        }),
        [POS],
      ),
    );
    renderWithProviders(<VenuePlansScreen />);
    expect(await screen.findByTestId('venue-plan-status')).toHaveTextContent(/Smart/);
    expect(mockRequest).toHaveBeenCalledWith(expect.anything(), { venue_id: 'v1' }, { auth: true });
    expect(screen.getByTestId('venue-plan-status')).toHaveTextContent(/Runs until .*2027/);
    expect(screen.getByTestId('venue-plan-days')).toHaveTextContent('365 days left');
    expect(screen.queryByTestId('venue-plan-ended')).toBeNull();
    expect(screen.queryByTestId('venue-plan-pending')).toBeNull();
    // Every group of the shared list is here: switched on, waiting, and above this plan.
    for (const group of VENUE_PLAN_GROUPS)
      expect(screen.getByTestId(`venue-plan-group-${group.key}`)).toBeTruthy();
    expect(screen.getByTestId('venue-plan-feature-pos')).toHaveTextContent(/Included$/);
    expect(screen.getByTestId('venue-plan-feature-tables')).toHaveTextContent(
      /Included · Coming soon$/,
    );
    expect(screen.getByTestId('venue-plan-feature-footfall')).toHaveTextContent(
      /AI Smart Plus · Coming soon$/,
    );
    // The owner's own AI assistant (MCP) comes with AI Smart Plus, on its own switch.
    expect(screen.getByTestId('venue-plan-group-ai')).toHaveTextContent(/AI assistant \(MCP\)/);
    expect(screen.getByTestId('venue-plan-feature-mcp')).toHaveTextContent(
      /AI Smart Plus · Coming soon$/,
    );
    expect(screen.queryByTestId('venue-plan-pos-needs')).toBeNull();
  });

  it('sells nothing here: no price and no way to pay, only where to ask', async () => {
    mockRequest.mockResolvedValue(answer(status()));
    renderWithProviders(<VenuePlansScreen />);
    expect(await screen.findByText('To change the plan, write to Duncit support.')).toBeTruthy();
    expect(screen.queryByText(/₹|^Get |^Upgrade |^Renew |^Pay /)).toBeNull();
    expect(screen.queryByTestId('venue-plan-days')).toBeNull();
  });

  it('says which plan ended, and which chosen one waits for its payment', async () => {
    mockRequest.mockResolvedValue(
      answer(
        status({
          status: 'EXPIRED',
          last_plan: 'BASIC',
          ends_at: '2026-12-01T06:00:00.000Z',
          requested_plan: 'SMART',
          payment_pending: true,
        }),
      ),
    );
    renderWithProviders(<VenuePlansScreen />);
    expect(await screen.findByTestId('venue-plan-ended')).toHaveTextContent(
      /^Basic ended on .*2026\. The venue is on Free now\.$/,
    );
    expect(screen.getByTestId('venue-plan-pending')).toHaveTextContent(
      'Smart is chosen. It starts when the payment is received.',
    );
  });

  it('says the plan did not load, and reads it again on Retry', async () => {
    mockRequest.mockRejectedValueOnce(new Error('offline'));
    renderWithProviders(<VenuePlansScreen />);
    expect(await screen.findByTestId('venue-plan-error')).toBeTruthy();
    mockRequest.mockResolvedValue(answer(status()));
    fireEvent.press(screen.getByTestId('venue-plan-retry'));
    expect(await screen.findByTestId('venue-plan-status')).toBeTruthy();
  });
});

describe('the POS link', () => {
  const LINK = `${POD_WEB_BASE}/venues/smart/pos?venue=v1`;
  const open = async () => {
    mockRequest.mockResolvedValue(answer(status()));
    renderWithProviders(<VenuePlansScreen />);
    expect(await screen.findByText(LINK)).toBeTruthy();
    expect(screen.getByTestId('venue-plan-pos-needs')).toHaveTextContent(
      'The link works once the venue is on Smart.',
    );
  };

  it('copies the venue’s own link and says so', async () => {
    await open();
    fireEvent.press(screen.getByTestId('venue-plan-pos-copy'));
    expect(await screen.findByText('POS link copied')).toBeTruthy();
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(LINK);
  });

  it('sends it through the phone’s share sheet', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    await open();
    fireEvent.press(screen.getByTestId('venue-plan-pos-share'));
    await waitFor(() => expect(share).toHaveBeenCalledWith({ message: LINK }));
  });

  it('says when the link could not be copied', async () => {
    jest.mocked(Clipboard.setStringAsync).mockRejectedValueOnce(new Error(''));
    await open();
    fireEvent.press(screen.getByTestId('venue-plan-pos-copy'));
    expect(await screen.findByTestId('venue-plan-pos-error')).toHaveTextContent(
      'The link could not be copied',
    );
    expect(screen.queryByText('POS link copied')).toBeNull();
  });
});

describe('PlanGate', () => {
  const mount = (flags: readonly (typeof POS | typeof TABLES | typeof REPORTS)[] = [POS]) =>
    renderWithProviders(
      <PlanGate flags={flags}>
        <Text>The tool</Text>
      </PlanGate>,
    );

  it('opens a tool the plan has, by any of its features', async () => {
    mockRequest.mockResolvedValue(answer(status({ features: [REPORTS] })));
    mount([POS, REPORTS]);
    expect(screen.getByTestId('venue-plan-loading')).toBeTruthy();
    expect(screen.queryByText('The tool')).toBeNull();
    expect(await screen.findByText('The tool')).toBeTruthy();
  });

  it('names the plan that has the tool, without a price, and leads to Plans', async () => {
    mockRequest.mockResolvedValue(answer(status({ features: [TABLES] })));
    mount();
    expect(await screen.findByText('This is part of the Smart plan')).toBeTruthy();
    expect(screen.getByText('Write to Duncit support to move this venue to Smart.')).toBeTruthy();
    expect(screen.queryByText('The tool')).toBeNull();
    expect(screen.queryByTestId('venue-plan-finish')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-plan-locked-see'));
    expect(mockNavigate).toHaveBeenCalledWith('VenuePlans');
  });

  it('opens a counter whose plan ended to finish its bills', async () => {
    mockRequest.mockResolvedValue(answer(status({ status: 'EXPIRED', last_plan: 'SMART' })));
    mount();
    fireEvent.press(await screen.findByTestId('venue-plan-finish'));
    expect(screen.getByText('The tool')).toBeTruthy();
    expect(screen.queryByTestId('venue-plan-locked')).toBeNull();
  });

  it('leaves a switched-off tool to its own note, and asks for no plan', () => {
    mockFlags = on(TABLES);
    mount();
    expect(screen.getByText('The tool')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('opens the tool when the plan cannot be read: the server still refuses what is not paid for', async () => {
    mockRequest.mockRejectedValue(new Error('offline'));
    mount();
    expect(await screen.findByText('The tool')).toBeTruthy();
  });

  it('asks nothing for a paired device, which has a venue id but no venue list', () => {
    pick(null, { venueId: 'v1' });
    mount();
    expect(screen.getByText('The tool')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('waits for the venues, and leaves "no venue" to the tool', () => {
    pick(null, { isLoading: true });
    const view = mount();
    expect(screen.getByTestId('venue-plan-loading')).toBeTruthy();
    pick(null);
    view.rerender(
      <PlanGate flags={[POS]}>
        <Text>The tool</Text>
      </PlanGate>,
    );
    expect(screen.getByText('The tool')).toBeTruthy();
  });

  it('never reads one venue’s plan as another’s', async () => {
    mockRequest.mockResolvedValueOnce(answer(status({ features: [POS] })));
    const view = mount();
    expect(await screen.findByText('The tool')).toBeTruthy();
    let finish: (value: unknown) => void = () => undefined;
    mockRequest.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    pick(GREEN);
    view.rerender(
      <PlanGate flags={[POS]}>
        <Text>The tool</Text>
      </PlanGate>,
    );
    expect(screen.queryByText('The tool')).toBeNull();
    expect(mockRequest).toHaveBeenLastCalledWith(
      expect.anything(),
      { venue_id: 'v2' },
      { auth: true },
    );
    await act(async () => finish(answer(status({ venue_id: 'v2' }))));
    expect(screen.getByTestId('venue-plan-locked')).toBeTruthy();
  });
});

describe('withVenuePlan', () => {
  const option = (key: string) => {
    const found = STUDIO_OPTION_LIST.VENUE.find((item) => item.key === key);
    if (!found) throw new Error(`no option ${key}`);
    return found;
  };
  const Tool: ComponentType = () => <Text>The tool</Text>;

  it('keeps the option’s title, the way back and the venue pick around the lock', async () => {
    mockRequest.mockResolvedValue(answer(status()));
    const Locked = withVenuePick(withVenuePlan(Tool, option('smart-pos')));
    renderWithProviders(<Locked />);
    expect(await screen.findByTestId('venue-plan-locked')).toBeTruthy();
    expect(screen.getByTestId('venue-smart-pos-plan')).toBeTruthy();
    expect(screen.getByText('POS counter')).toBeTruthy();
    expect(screen.getByTestId('venue-smart-venue-pick')).toBeTruthy();
  });

  it('shows the screen itself, with no frame around it, once the plan has it', async () => {
    mockRequest.mockResolvedValue(answer(status({ features: [POS] })));
    const Open = withVenuePlan(Tool, option('smart-pos'));
    renderWithProviders(<Open />);
    expect(await screen.findByText('The tool')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-pos-plan')).toBeNull();
  });

  it('leaves a screen no plan sells as it is, and names the others after their screen', () => {
    expect(withVenuePlan(Tool, option('plans'))).toBe(Tool);
    expect(withVenuePlan(Tool, option('smart-pos')).displayName).toBe('withVenuePlan(Tool)');
    const Named = () => null;
    Named.displayName = 'NamedScreen';
    expect(withVenuePlan(Named, option('smart-pos')).displayName).toBe(
      'withVenuePlan(NamedScreen)',
    );
  });
});
