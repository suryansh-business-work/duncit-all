import { hostRequestPrefill, hostRequestTone, type HostVenueRequestKind } from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

interface HostRequestMock {
  /** COUNTERED, REJECTED, EXPIRED or HOST_REJECTED. */
  kind: HostVenueRequestKind;
  rate: number;
}

const LAST = {
  kind: 'REJECTED' as const,
  pod_id: 'DUN-POD-4821',
  pod_title: 'Sunday Badminton Doubles',
  pod_type: 'PAID',
  no_of_spots: 12,
  venue_id: '66f1a2b3c4d5e6f708192d01',
  venue_name: 'Play Arena',
  start_at: '2030-06-01T13:30:00.000Z',
  end_at: '2030-06-01T15:30:00.000Z',
  happened_at: '2030-05-20T09:00:00.000Z',
};

export const hostVenueRequestDemos: PackageDemo[] = [
  defineDemo<HostRequestMock>({
    id: 'host-venue-requests',
    title: 'What a host hears about a venue request, and what a new one starts from',
    note:
      'kind picks the wording and look of the home card: COUNTERED asks for a reply, EXPIRED says the time ran out, and a rejection (or a counter the host turned down) asks for another venue. The prefill is the last terms and window, which the quick re-request starts from.',
    mock: { kind: 'EXPIRED', rate: 500 },
    compute: ({ kind, rate }) => {
      const terms = { model: 'PER_GUEST', rate, pets: false, offerings: ['Two courts'], note: '', space_label: '' };
      return {
        'Worded as': hostRequestTone(kind),
        'A new request starts from': hostRequestPrefill({ ...LAST, kind, terms }),
      };
    },
  }),
];
