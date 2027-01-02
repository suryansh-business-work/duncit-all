import { Linking } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { VenueGoogleState } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { answerFrom } from '../../cameras/__fixtures__/cameras';
import { GOOGLE_CONNECTED, GOOGLE_NOT_CONNECTED, SETTINGS } from '../__fixtures__/reputation';
import {
  VenueSmartReputationChooseLocationDocument,
  VenueSmartReputationConnectUrlDocument,
  VenueSmartReputationDisconnectDocument,
} from '../mutations';
import {
  VenueSmartReputationGoogleLocationsDocument,
  VenueSmartReputationGoogleReviewsDocument,
  VenueSmartReputationGoogleStateDocument,
  VenueSmartReputationSettingsDocument,
} from '../queries';
import { ReviewsSection } from '../reviews/ReviewsSection';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => undefined }));

const EMPTY_REVIEWS = { venueGoogleReviews: { reviews: [], next_page_token: null } };
const UNMAPPED = { ...GOOGLE_CONNECTED, location_chosen: false, location_title: '' };
const LOCATIONS = [
  { location_name: 'locations/1', title: 'Cafe Blue', verified: true, address: 'Hazratganj' },
  { location_name: 'locations/2', title: 'Cafe Blue Annex', verified: false, address: '' },
];

/** Every read answers: the status as given, the settings and an empty page of reviews unless overridden. */
const serve = (status: unknown, more: [unknown, unknown][] = []) =>
  mockRequest.mockImplementation(
    answerFrom(
      new Map<unknown, unknown>([
        [VenueSmartReputationGoogleStateDocument, status],
        [VenueSmartReputationSettingsDocument, { venueReputationSettings: SETTINGS }],
        [VenueSmartReputationGoogleReviewsDocument, EMPTY_REVIEWS],
        ...more,
      ]),
    ),
  );
const statusOf = (venueGoogleStatus: unknown) => ({ venueGoogleStatus });
const render = () => renderWithProviders(<ReviewsSection venueId="v1" />);
const openUrl = jest.spyOn(Linking, 'openURL');

beforeEach(() => {
  mockRequest.mockReset();
  openUrl.mockReset().mockResolvedValue(true);
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Google Business Profile', () => {
  it('offers Connect while nothing is linked, and opens Google’s sign-in in the browser', async () => {
    serve(statusOf(GOOGLE_NOT_CONNECTED), [
      [
        VenueSmartReputationConnectUrlDocument,
        { venueGoogleConnectUrl: 'https://accounts.google.com/o?x=1' },
      ],
    ]);
    render();
    expect(await screen.findByText('Google Business Profile is not connected')).toBeTruthy();
    expect(screen.getByTestId('reputation-google-help')).toHaveTextContent(
      'Connect the Google account that manages this venue to read and reply to its reviews here.',
    );
    expect(screen.getByTestId('reputation-reviews-not-connected')).toHaveTextContent(
      'Connect Google first to see your reviews.',
    );
    expect(screen.queryByTestId('reputation-google-disconnect')).toBeNull();
    expect(screen.getByText('Duncit is not endorsed by or affiliated with Google.')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Connect Google'));
    });
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationConnectUrlDocument,
      { venue_id: 'v1' },
      { auth: true },
    );
    expect(openUrl).toHaveBeenCalledWith('https://accounts.google.com/o?x=1');
    expect(mockRequest).not.toHaveBeenCalledWith(
      VenueSmartReputationGoogleReviewsDocument,
      expect.anything(),
      expect.anything(),
    );
  });

  it('says Google sign-in is not set up yet instead of offering Connect', async () => {
    serve(statusOf({ ...GOOGLE_NOT_CONNECTED, oauth_ready: false }));
    render();
    expect(
      await screen.findByText(
        'Google sign-in is not set up on Duncit yet. Please contact Duncit support.',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('reputation-google-connect')).toBeNull();
  });

  it.each([
    ['the server refuses', new Error(''), null],
    ['the browser cannot open', null, new Error('')],
  ])('says plainly when Connect fails because %s', async (_case, serverError, browserError) => {
    serve(statusOf(GOOGLE_NOT_CONNECTED), [
      [
        VenueSmartReputationConnectUrlDocument,
        serverError ?? { venueGoogleConnectUrl: 'https://accounts.google.com/o' },
      ],
    ]);
    if (browserError) openUrl.mockRejectedValue(browserError);
    render();
    const connect = await screen.findByTestId('reputation-google-connect');
    await act(async () => {
      fireEvent.press(connect);
    });
    expect(screen.getByTestId('reputation-google-error')).toHaveTextContent(
      'Google could not be connected. Please try again.',
    );
  });

  it('offers Connect again after the sign-in expired, with what is still linked', async () => {
    serve(statusOf({ ...GOOGLE_CONNECTED, state: VenueGoogleState.AuthorizationExpired }));
    render();
    expect(await screen.findByText('Google sign-in expired')).toBeTruthy();
    expect(screen.getByLabelText('Connect again')).toBeTruthy();
    expect(screen.getByLabelText('Account: owner@cafeblue.in')).toBeTruthy();
    expect(screen.getByLabelText('Location: Cafe Blue, Hazratganj')).toBeTruthy();
    expect(screen.getByText(/^Last checked .+/)).toBeTruthy();
    expect(screen.getByTestId('reputation-reviews-not-connected')).toBeTruthy();
  });

  it('reads the reviews once connected and mapped, and while a check failed', async () => {
    serve(statusOf(GOOGLE_CONNECTED));
    const view = render();
    expect(await screen.findByText('No Google reviews to show.')).toBeTruthy();
    expect(screen.queryByTestId('reputation-google-connect')).toBeNull();
    view.unmount();
    serve(statusOf({ ...GOOGLE_CONNECTED, state: VenueGoogleState.SyncFailed }));
    render();
    expect(await screen.findByText('Google did not answer the last time we checked')).toBeTruthy();
    expect(await screen.findByText('No Google reviews to show.')).toBeTruthy();
  });

  it('reads no reviews for a mapped location Google has not verified', async () => {
    serve(
      statusOf({
        ...GOOGLE_CONNECTED,
        state: VenueGoogleState.VerificationRequired,
        google_email: '',
        last_sync_at: null,
      }),
    );
    render();
    expect(await screen.findByTestId('reputation-reviews-not-connected')).toBeTruthy();
    expect(screen.getByLabelText('Location: Cafe Blue, Hazratganj')).toBeTruthy();
    expect(screen.queryByLabelText(/^Account:/)).toBeNull();
    expect(screen.queryByText(/^Last checked/)).toBeNull();
  });

  it('disconnects only after a confirmation, and can be cancelled', async () => {
    serve(statusOf(GOOGLE_CONNECTED), [
      [VenueSmartReputationDisconnectDocument, { disconnectVenueGoogle: GOOGLE_NOT_CONNECTED }],
    ]);
    render();
    fireEvent.press(await screen.findByTestId('reputation-google-disconnect'));
    expect(screen.getByText('Disconnect Google?')).toBeTruthy();
    fireEvent.press(screen.getByTestId('reputation-google-disconnect-confirm-cancel'));
    expect(screen.queryByText('Disconnect Google?')).toBeNull();
    fireEvent.press(screen.getByTestId('reputation-google-disconnect'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('reputation-google-disconnect-confirm-confirm'));
    });
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationDisconnectDocument,
      { venue_id: 'v1' },
      { auth: true },
    );
    expect(screen.getByText('Google Business Profile is not connected')).toBeTruthy();
    expect(screen.getByTestId('reputation-reviews-not-connected')).toBeTruthy();
  });

  it('keeps the link and says why when Disconnect fails', async () => {
    serve(statusOf(GOOGLE_CONNECTED), [
      [
        VenueSmartReputationDisconnectDocument,
        new Error('Only the venue owner can connect Google'),
      ],
    ]);
    render();
    fireEvent.press(await screen.findByTestId('reputation-google-disconnect'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('reputation-google-disconnect-confirm-confirm'));
    });
    expect(screen.getByTestId('reputation-google-error')).toHaveTextContent(
      'Only the venue owner can connect Google',
    );
    expect(screen.getByText('Google Business Profile connected')).toBeTruthy();
  });

  it('asks which location is this venue’s, then reads its reviews', async () => {
    serve(statusOf(UNMAPPED), [
      [VenueSmartReputationGoogleLocationsDocument, { venueGoogleLocations: LOCATIONS }],
      [VenueSmartReputationChooseLocationDocument, { chooseVenueGoogleLocation: GOOGLE_CONNECTED }],
    ]);
    render();
    expect(await screen.findByText('Choose the location for this venue')).toBeTruthy();
    expect(await screen.findByText('Cafe Blue Annex')).toBeTruthy();
    expect(screen.getByText('Hazratganj')).toBeTruthy();
    expect(screen.getAllByText('Not verified')).toHaveLength(1);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Use this location: Cafe Blue'));
    });
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationChooseLocationDocument,
      { venue_id: 'v1', location_name: 'locations/1' },
      { auth: true },
    );
    expect(screen.queryByTestId('reputation-google-locations')).toBeNull();
    expect(await screen.findByText('No Google reviews to show.')).toBeTruthy();
  });

  it('says when the account manages no location, and when a choice fails', async () => {
    serve(statusOf(UNMAPPED), [
      [VenueSmartReputationGoogleLocationsDocument, { venueGoogleLocations: [] }],
    ]);
    const view = render();
    expect(await screen.findByText('This Google account manages no locations.')).toBeTruthy();
    view.unmount();
    serve(statusOf(UNMAPPED), [
      [VenueSmartReputationGoogleLocationsDocument, { venueGoogleLocations: LOCATIONS }],
      [VenueSmartReputationChooseLocationDocument, new Error('')],
    ]);
    render();
    const use = await screen.findByTestId('reputation-location-use-locations/2');
    await act(async () => {
      fireEvent.press(use);
    });
    expect(screen.getByTestId('reputation-google-locations-error')).toHaveTextContent(
      'That did not work. Please try again.',
    );
  });

  it('checks Google again on Refresh, and offers Retry when the status could not load', async () => {
    serve(new Error('Network request failed'));
    render();
    const retry = await screen.findByTestId('reputation-google-status-retry');
    serve(statusOf(GOOGLE_NOT_CONNECTED));
    fireEvent.press(retry);
    const again = await screen.findByTestId('reputation-google-refresh');
    serve(statusOf(GOOGLE_CONNECTED));
    fireEvent.press(again);
    await waitFor(() => expect(screen.getByText('Google Business Profile connected')).toBeTruthy());
  });
});
