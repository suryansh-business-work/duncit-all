import { isFeatureOff, smartErrorCode, venueSmartPath, type VenueSmartPlace } from '@duncit/venue-smart/common';
import { defineDemo, defineDemos } from '../types';

interface PathsMock {
  places: VenueSmartPlace[];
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
