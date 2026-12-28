import { isVenueTypeLocked, venueSetupNoteKey, venueSetupRows, type VenueSetupProgressView } from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

interface SetupMock {
  venue: { status: string; venue_type: string };
  setup_progress: VenueSetupProgressView;
}

export const venueSetupDemos: PackageDemo[] = [
  defineDemo<SetupMock>({
    id: 'venue-setup-progress',
    title: 'venue-setup-progress — what a venue still has to fill',
    note: 'Empty a missing list and that part is done. Clear venue_type and an approved venue may pick one again.',
    mock: {
      venue: { status: 'APPROVED', venue_type: 'Cafe' },
      setup_progress: {
        percent: 53,
        ready: false,
        sections: [
          { key: 'TYPE_CAPACITY', required: true, done: 2, total: 2, missing: [] },
          { key: 'AMENITIES', required: false, done: 1, total: 3, missing: ['FACILITIES', 'SECURITY'] },
          { key: 'FEES', required: true, done: 0, total: 1, missing: ['MIN_BUSINESS'] },
        ],
      },
    },
    compute: ({ venue, setup_progress }) => ({
      note: venueSetupNoteKey(setup_progress),
      rows: venueSetupRows(setup_progress).map(({ key, done, needed, missingKeys, target }) => ({
        key,
        done,
        needed,
        missingKeys,
        opens: target.path,
      })),
      typeLocked: isVenueTypeLocked(venue),
    }),
  }),
];
