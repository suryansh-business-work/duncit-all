import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import type { VenueSetupProgressView } from '@duncit/utils';

import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';
import { VenueSetupCard } from '../VenueSetupCard';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;

const PROGRESS: VenueSetupProgressView = {
  percent: 53,
  ready: false,
  sections: [
    { key: 'TYPE_CAPACITY', required: true, done: 2, total: 2, missing: [] },
    {
      key: 'AMENITIES',
      required: false,
      done: 1,
      total: 3,
      missing: ['FACILITIES', 'SECURITY'],
    },
    { key: 'FEES', required: true, done: 0, total: 1, missing: ['MIN_BUSINESS'] },
  ],
};
const answer = (setup_progress?: VenueSetupProgressView | null) =>
  mockRequest.mockResolvedValue({ myVenues: [{ id: 'v2' }, { id: 'v1', setup_progress }] });

beforeEach(() => jest.clearAllMocks());

describe('VenueSetupCard', () => {
  it('shows how much of the picked venue is set up and what each part lacks', async () => {
    answer(PROGRESS);
    renderWithProviders(<VenueSetupCard venueId="v1" />);
    expect(await screen.findByTestId('venue-setup-card')).toHaveTextContent(
      /Venue setup.*53% done/,
    );
    expect(screen.getByTestId('venue-setup-bar').props['aria-label']).toBe('53% done');
    expect(screen.getByText(/Fill the parts marked Needed/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Type and capacity. Done')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Amenities and security. Optional. Not filled: Facilities, Security'),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Minimum business. Needed. Not filled: Minimum business'),
    ).toBeOnTheScreen();
  });

  it('opens the screen that fills a part', async () => {
    answer({ ...PROGRESS, percent: 92, ready: true });
    renderWithProviders(<VenueSetupCard venueId="v1" />);
    fireEvent.press(await screen.findByTestId('venue-setup-FEES'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueFees');
    expect(screen.getByText(/Everything a booking needs is filled/)).toBeOnTheScreen();
  });

  it.each([
    ['the venue is fully set up', { ...PROGRESS, percent: 100, ready: true }],
    ['the server gives no progress', null],
  ])('shows nothing when %s', async (_name, progress) => {
    answer(progress);
    renderWithProviders(<VenueSetupCard venueId="v1" />);
    await waitFor(() => expect(mockRequest).toHaveBeenCalled());
    expect(screen.queryByTestId('venue-setup-card')).toBeNull();
  });

  it('logs a failed load and shows nothing', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    mockRequest.mockRejectedValue(new Error('offline'));
    renderWithProviders(<VenueSetupCard venueId="v1" />);
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('venueSetup', 'progress', { error: expect.any(Error) }),
    );
    expect(screen.queryByTestId('venue-setup-card')).toBeNull();
    warn.mockRestore();
  });
});
