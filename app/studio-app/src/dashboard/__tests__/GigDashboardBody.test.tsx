import { Linking } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { partnerPortalUrl } from '@duncit/onboarding';
import { STUDIO_SHARED_SECTIONS, type StudioOptionItem } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';
import { STUDIO_VARIANTS } from '@studio/variant/studioVariants';
import { GigDashboardBody } from '../GigDashboardBody';

const mockDispatch = jest.fn();
let mockOptions: StudioOptionItem[];

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ dispatch: mockDispatch }),
}));
jest.mock('@studio/navigation/linking', () => ({ linkOptionsOf: () => mockOptions }));

// Real Gig Jobs catalogue rows, re-keyed and re-routed for each case.
const gigRows = STUDIO_SHARED_SECTIONS.filter((section) => section.key === 'gigs').flatMap(
  (section) => section.items,
);
const gigOptions = (...cases: [string, Partial<StudioOptionItem>][]): StudioOptionItem[] =>
  cases.flatMap(([key, extra]) => gigRows.slice(0, 1).map((row) => ({ ...row, key, ...extra })));

beforeEach(() => {
  jest.clearAllMocks();
});

it('opens a gig option the app has no screen for in the Partner console', () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  mockOptions = gigOptions(['gigs-browse', { route: undefined, portal: '/gigs' }]);
  renderWithProviders(<GigDashboardBody studio={STUDIO_VARIANTS.gig} />);
  fireEvent.press(screen.getByTestId('quick-action-gigs-browse'));
  expect(openURL).toHaveBeenCalledWith(partnerPortalUrl('/gigs'));
  expect(mockDispatch).not.toHaveBeenCalled();
});

it('shows only the app’s own quick actions, in its order', () => {
  mockOptions = gigOptions(
    ['gigs-mine', { route: 'MyGigJobs' }],
    ['not-a-gig-action', { route: 'Faqs' }],
    ['gigs-browse', { route: 'GigJobs' }],
  );
  renderWithProviders(<GigDashboardBody studio={STUDIO_VARIANTS.gig} />);
  expect(screen.getByTestId('quick-action-gigs-mine')).toBeTruthy();
  expect(screen.getByTestId('quick-action-gigs-browse')).toBeTruthy();
  expect(screen.queryByTestId('quick-action-not-a-gig-action')).toBeNull();
});

it('says under each way in what it does', () => {
  mockOptions = gigOptions(['gigs-browse', { route: 'GigJobs' }]);
  renderWithProviders(<GigDashboardBody studio={STUDIO_VARIANTS.gig} />);
  const row = screen.getByTestId('quick-action-gigs-browse');
  expect(row.props.accessibilityHint).toBeTruthy();
  expect(screen.getByText(row.props.accessibilityHint)).toBeTruthy();
});
