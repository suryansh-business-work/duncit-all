import type { IPod } from '../../../pod/pod.model';
import { buildHostAgainPayload } from '../../pod-draft.host-again';
import type { HostAgainSource } from '../../pod-draft.host-again-source';

const source = { club: null, venue: null, hostCategories: [], liveProductIds: new Set<string>() } as unknown as HostAgainSource;

describe('a copy of an earlier pod', () => {
  it('keeps whether each venue charge was mandatory, and guesses nothing for one that never said', () => {
    const pod = {
      pod_mode: 'VIRTUAL',
      place_charges: [
        { label: 'Entry', amount: 100, is_mandatory: true },
        { label: 'Table', amount: 50, note: 'Per table', is_mandatory: false },
        { label: 'Parking', amount: 20 },
      ],
    } as unknown as IPod;
    expect(buildHostAgainPayload(pod, source).place_charges).toEqual([
      { label: 'Entry', amount: 100, note: '', is_mandatory: true },
      { label: 'Table', amount: 50, note: 'Per table', is_mandatory: false },
      { label: 'Parking', amount: 20, note: '', is_mandatory: null },
    ]);
  });
});
