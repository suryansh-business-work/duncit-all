import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { m, mountReputation, q, sentAs, serverError, status, STAY_PENDING, statusAnswer, VENUE, type ScriptedResult, type SentOperation } from './reputationFixtures';

const QUIET = { VenueReputationDashboard: STAY_PENDING };

const googleLocation = (over: Record<string, unknown> = {}) => ({
  location_name: 'locations/111',
  title: 'Blue Kettle Indiranagar',
  verified: true,
  address: '12th Main, Bengaluru',
  ...over,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Google Business Profile: where the link stands', () => {
  it('names the connected account and location, when Google was last checked, and that Duncit is not Google', async () => {
    mountReputation({ answers: QUIET });
    const card = await screen.findByTestId('reputation-google');
    expect(within(card).getByRole('heading', { name: 'Google Business Profile connected' })).toBeInTheDocument();
    expect(card).toHaveTextContent('Reviews are read live from Google and are not stored by Duncit.');
    const account = screen.getByTestId('reputation-google-account');
    expect(within(account).getByText('Account')).toBeInTheDocument();
    expect(within(account).getByText('owner@bluekettle.in')).toBeInTheDocument();
    const location = screen.getByTestId('reputation-google-location');
    expect(within(location).getByText('Location')).toBeInTheDocument();
    expect(within(location).getByText('Blue Kettle Indiranagar')).toBeInTheDocument();
    expect(card).toHaveTextContent('Last checked 16 Dec 2026');
    expect(card).toHaveTextContent('Duncit is not endorsed by or affiliated with Google.');
    expect(within(card).getByRole('button', { name: 'Connect again' })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Disconnect Google' })).toBeInTheDocument();
    expect(screen.queryByTestId('reputation-google-locations')).toBeNull();
  });

  it('offers Connect, and nothing to disconnect, to a venue that never connected', async () => {
    mountReputation({ answers: { ...QUIET, VenueReputationGoogleStatus: statusAnswer({ state: 'NOT_CONNECTED', google_email: '', location_chosen: false, location_title: '', last_sync_at: null }) } });
    const card = await screen.findByTestId('reputation-google');
    expect(within(card).getByRole('heading', { name: 'Google Business Profile is not connected' })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Connect Google' })).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Disconnect Google' })).toBeNull();
    expect(screen.queryByTestId('reputation-google-account')).toBeNull();
    expect(card).not.toHaveTextContent('Last checked');
  });

  it('says Google sign-in is not set up yet, and offers no Connect, while Duncit has no Google client', async () => {
    mountReputation({ answers: { ...QUIET, VenueReputationGoogleStatus: statusAnswer({ state: 'AUTHORIZATION_EXPIRED', oauth_ready: false }) } });
    expect(await screen.findByTestId('reputation-google-not-ready')).toHaveTextContent('Google sign-in is not set up on Duncit yet.');
    expect(screen.getByRole('heading', { name: 'Google sign-in expired' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Connect again' })).toBeNull();
  });

  it('shows a failed status read with Try again', async () => {
    let answer: ScriptedResult = serverError('INTERNAL', 'Status is down');
    mountReputation({ answers: { ...QUIET, VenueReputationGoogleStatus: () => answer } });
    const alert = await screen.findByTestId('reputation-google-error');
    expect(alert).toHaveTextContent('Status is down');
    answer = statusAnswer();
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Google Business Profile connected' })).toBeInTheDocument();
  });
});

describe('Google Business Profile: connect and disconnect', () => {
  it('sends the owner to Google’s own sign-in page', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...globalThis.location, assign });
    const sent: SentOperation[] = [];
    mountReputation({ sent, answers: { ...QUIET, VenueReputationConnectGoogle: m({ venueGoogleConnectUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=abc' }) } });
    fireEvent.click(await screen.findByRole('button', { name: 'Connect again' }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?state=abc'));
    expect(sentAs(sent, 'VenueReputationConnectGoogle')).toEqual([{ venue_id: VENUE }]);
  });

  it('says only the owner can connect when the server refuses a manager or staff', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...globalThis.location, assign });
    mountReputation({ answers: { ...QUIET, VenueReputationConnectGoogle: serverError('FORBIDDEN', 'Owner only') } });
    fireEvent.click(await screen.findByRole('button', { name: 'Connect again' }));
    expect(await screen.findByTestId('reputation-google-action-error')).toHaveTextContent('Only the venue owner can connect or disconnect Google.');
    expect(assign).not.toHaveBeenCalled();
  });

  it('shows the server’s own words for any other failure', async () => {
    mountReputation({ answers: { ...QUIET, VenueReputationConnectGoogle: serverError('GOOGLE_UNAVAILABLE', 'Google is not answering') } });
    fireEvent.click(await screen.findByRole('button', { name: 'Connect again' }));
    expect(await screen.findByTestId('reputation-google-action-error')).toHaveTextContent('Google is not answering');
  });

  it('disconnects only after the owner confirms, then reads the status again', async () => {
    const sent: SentOperation[] = [];
    const disconnected = { state: 'NOT_CONNECTED', oauth_ready: true, google_email: '', location_chosen: false, location_title: '', last_sync_at: null };
    let state = statusAnswer();
    mountReputation({
      sent,
      answers: {
        ...QUIET,
        VenueReputationGoogleStatus: () => state,
        VenueReputationDisconnectGoogle: () => {
          state = statusAnswer(disconnected);
          return m({ disconnectVenueGoogle: disconnected });
        },
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect Google' }));
    const ask = await screen.findByRole('dialog', { name: 'Disconnect Google?' });
    expect(ask).toHaveTextContent('Replies already on Google stay there.');
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sentAs(sent, 'VenueReputationDisconnectGoogle')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect Google' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Disconnect Google' }));
    expect(await screen.findByRole('heading', { name: 'Google Business Profile is not connected' })).toBeInTheDocument();
    expect(sentAs(sent, 'VenueReputationDisconnectGoogle')).toEqual([{ venue_id: VENUE }]);
  });
});

describe('Google Business Profile: the location to use', () => {
  const unmapped = statusAnswer({ location_chosen: false, location_title: '' });

  it('lists the account’s locations, marks the unverified one, and maps the one picked', async () => {
    const sent: SentOperation[] = [];
    mountReputation({
      sent,
      answers: {
        ...QUIET,
        VenueReputationGoogleStatus: unmapped,
        VenueReputationGoogleLocations: q({ venueGoogleLocations: [googleLocation(), googleLocation({ location_name: 'locations/222', title: 'Blue Kettle Koramangala', verified: false })] }),
        VenueReputationChooseLocation: m({ chooseVenueGoogleLocation: status() }),
      },
    });
    const list = await screen.findByTestId('reputation-google-locations');
    expect(within(list).getByRole('heading', { name: 'Choose the location for this venue' })).toBeInTheDocument();
    const rows = await within(list).findAllByTestId('reputation-google-location-row');
    expect(rows[0]).not.toHaveTextContent('Not verified');
    expect(rows[1]).toHaveTextContent('Blue Kettle Koramangala12th Main, BengaluruNot verified');
    fireEvent.click(within(list).getByRole('button', { name: 'Use this location: Blue Kettle Koramangala' }));
    await waitFor(() => expect(sentAs(sent, 'VenueReputationChooseLocation')).toEqual([{ venue_id: VENUE, location_name: 'locations/222' }]));
  });

  it('says when the account manages no location', async () => {
    mountReputation({ answers: { ...QUIET, VenueReputationGoogleStatus: unmapped, VenueReputationGoogleLocations: q({ venueGoogleLocations: [] }) } });
    expect(await screen.findByText('This Google account manages no locations.')).toBeInTheDocument();
  });

  it('says only the owner can map a location when the server refuses', async () => {
    mountReputation({
      answers: {
        ...QUIET,
        VenueReputationGoogleStatus: unmapped,
        VenueReputationGoogleLocations: q({ venueGoogleLocations: [googleLocation()] }),
        VenueReputationChooseLocation: serverError('FORBIDDEN', 'Owner only'),
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Use this location: Blue Kettle Indiranagar' }));
    expect(await screen.findByTestId('reputation-google-location-error')).toHaveTextContent('Only the venue owner can connect or disconnect Google.');
  });
});
