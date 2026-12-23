import { isFeatureOff, smartErrorCode, venueSmartPath, type VenueSmartPlace } from '@duncit/venue-smart/common';
import { reputationWindow, showsGoogleNumbers, REPUTATION_PERIOD_DAYS } from '@duncit/venue-smart/reputation';
import type { VenueGoogleState } from '@duncit/gql-types';
import { defineDemo, defineDemos } from '../types';

interface PathsMock {
  places: VenueSmartPlace[];
}

interface ReputationMock {
  /** Noon in Lucknow, the moment the Overview asks from. */
  now: string;
  states: VenueGoogleState[];
}

interface ErrorsMock {
  /** What Apollo hands a page when a call fails: the server's errors with their codes. */
  failures: { label: string; error: unknown }[];
}

export default defineDemos('venue-smart', [
  defineDemo<PathsMock>({
    id: 'paths',
    title: 'Where each Venue Smart place opens, on the Partners portal and mWeb alike',
    note: '@duncit/venue-smart/common: one route per list, and a table or camera page under its list. Ids are encoded, so a label such as "Patio 2" stays one path segment.',
    mock: {
      places: [
        { to: 'tables' },
        { to: 'table', id: '676e1f0a9c3b2a0012ab34cd' },
        { to: 'devices' },
        { to: 'cameras' },
        { to: 'camera', id: 'Patio 2' },
      ],
    },
    compute: (mock) => ({ Paths: mock.places.map((place) => venueSmartPath(place)) }),
  }),
  defineDemo<ReputationMock>({
    id: 'reputation',
    title: 'Reviews & ratings: the periods the Overview reads, and when Google numbers may show',
    note: '@duncit/venue-smart/reputation: the Duncit rating and the Google rating are shown side by side and never added together. Google’s rating shows only while the profile is connected, or was and missed the last check.',
    mock: {
      now: '2026-12-17T06:30:00.000Z',
      states: ['NOT_CONNECTED', 'VERIFICATION_REQUIRED', 'API_ACCESS_PENDING', 'CONNECTED', 'SYNC_FAILED', 'AUTHORIZATION_EXPIRED'],
    },
    compute: (mock) => ({
      Periods: Object.fromEntries(REPUTATION_PERIOD_DAYS.map((days) => [`${days} days`, reputationWindow(days, new Date(mock.now))])),
      'Google numbers': Object.fromEntries(mock.states.map((state) => [state, showsGoogleNumbers(state)])),
    }),
  }),
  defineDemo<ErrorsMock>({
    id: 'errors',
    title: 'Telling "switched off" apart from any other failure',
    note: 'A FEATURE_DISABLED code means the Tech portal flag is off, so the page shows its switched-off card instead of an error. A failure with no code is a network problem.',
    mock: {
      failures: [
        { label: 'POS flag off', error: { graphQLErrors: [{ message: 'Venue Smart POS is switched off.', extensions: { code: 'FEATURE_DISABLED' } }] } },
        { label: 'Not your venue', error: { graphQLErrors: [{ message: 'You cannot manage this venue.', extensions: { code: 'FORBIDDEN' } }] } },
        { label: 'Offline', error: { message: 'Failed to fetch' } },
      ],
    },
    compute: (mock) =>
      Object.fromEntries(mock.failures.map((f) => [f.label, { code: smartErrorCode(f.error), switchedOff: isFeatureOff(f.error) }])),
  }),
]);
