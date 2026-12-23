import { fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';

import { answerFrom } from '../../cameras/__fixtures__/cameras';
import {
  DASHBOARD,
  FEEDBACK_PAGE,
  GOOGLE_NOT_CONNECTED,
  REPLY_PENDING,
  SETTINGS,
} from '../__fixtures__/reputation';
import {
  VenueSmartReputationDashboardDocument,
  VenueSmartReputationFeedbackDocument,
  VenueSmartReputationGoogleStatusDocument,
  VenueSmartReputationRepliesDocument,
  VenueSmartReputationSettingsDocument,
} from '../queries';
import { ReputationScreen } from '../ReputationScreen';
import { REPUTATION_TABS } from '../ReputationTabs';

const mockRequest = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }),
}));

const serve = () =>
  mockRequest.mockImplementation(
    answerFrom(
      new Map<unknown, unknown>([
        [VenueSmartReputationDashboardDocument, { venueReputationDashboard: DASHBOARD }],
        [VenueSmartReputationSettingsDocument, { venueReputationSettings: SETTINGS }],
        [VenueSmartReputationGoogleStatusDocument, { venueGoogleStatus: GOOGLE_NOT_CONNECTED }],
        [VenueSmartReputationRepliesDocument, { venueReviewReplies: [REPLY_PENDING] }],
        [VenueSmartReputationFeedbackDocument, { venueOwnerFeedback: FEEDBACK_PAGE }],
      ]),
    ),
  );

beforeEach(() => {
  mockRequest.mockReset();
  mockFlags = [{ key: VENUE_SMART_FLAGS.REPUTATION, enabled: true }];
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Reviews & ratings', () => {
  it('is switched off while its feature is off, and asks nothing', () => {
    mockFlags = undefined;
    renderWithProviders(<ReputationScreen />);
    expect(screen.getByText('This is switched off')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalledWith(
      VenueSmartReputationDashboardDocument,
      expect.anything(),
      expect.anything(),
    );
  });

  it('opens on the overview, with every section one tap away', async () => {
    serve();
    renderWithProviders(<ReputationScreen />);
    expect(screen.getByText('Reviews & ratings')).toBeTruthy();
    expect(await screen.findByTestId('reputation-duncit-rating')).toBeTruthy();
    const tabs = REPUTATION_TABS.map((tab) => screen.getByTestId(`reputation-tab-${tab}`));
    expect(tabs.map((tab) => tab.props['aria-label'])).toEqual([
      'Overview',
      'Google reviews',
      'Approvals',
      'Duncit feedback',
      'Review QR',
      'Settings',
    ]);
    expect(tabs.map((tab) => tab.props['aria-selected'])).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it.each([
    ['reviews', 'reputation-google'],
    ['approvals', `reputation-reply-${REPLY_PENDING.id}`],
    ['feedback', 'reputation-feedback-f1'],
    ['links', 'reputation-links-make'],
    ['settings', 'reputation-settings-save'],
  ])('shows the %s section when its tab is picked', async (tab, shown) => {
    serve();
    renderWithProviders(<ReputationScreen />);
    await screen.findByTestId('reputation-duncit-rating');
    fireEvent.press(screen.getByTestId(`reputation-tab-${tab}`));
    expect(await screen.findByTestId(shown)).toBeTruthy();
    expect(screen.getByTestId(`reputation-tab-${tab}`).props['aria-selected']).toBe(true);
    expect(screen.queryByTestId('reputation-duncit-rating')).toBeNull();
  });
});
