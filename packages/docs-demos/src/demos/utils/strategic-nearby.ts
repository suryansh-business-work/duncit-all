import {
  defaultNearbyView,
  nearbyCentreSourceText,
  nearbyCentreText,
  nearbyCountText,
  nearbyCrmStatus,
  nearbyLevelText,
  nearbyOwnerText,
  nearbyPdfPlaceText,
  nearbyPdfProblem,
  nearbyShortText,
  type NearbyAreaLike,
  type NearbyCentreLike,
} from '@duncit/utils';
import { strategicFallbackT as t } from '@duncit/strategic-network';
import { defineDemo, type PackageDemo } from '../../types';

interface ListMock {
  radius_km: number;
  hosts: number;
  venues: number;
  creators: number;
  communities: number;
}

interface LeadMock {
  crm_status: string;
  crm_tone: string;
  in_progress: boolean;
  assigned_to: string;
}

interface PdfMock {
  file: { name: string; type: string; size: number };
  person: { distance_km: number | null; inside_radius: boolean; in_list: boolean };
}

/** Strategic Nearby Mapping in words, as the Onboarding and CRM portals and the CRM app show it. */
export const strategicNearbyDemos: PackageDemo[] = [
  defineDemo<NearbyCentreLike>({
    id: 'nearby-centre',
    title: 'strategic-nearby — the address a search is measured from',
    note: 'Clear the address: a private one shows its city only. Set uses to 0 to drop the count.',
    mock: { group: 'EVENT', source: 'EVENT_VENUE', label: 'Clay Cafe', address: '4 Link Road, Andheri West, Mumbai', city: 'Mumbai', uses: 3 },
    compute: (mock) => ({ Address: nearbyCentreText(t, mock), Source: nearbyCentreSourceText(t, mock) }),
  }),
  defineDemo<ListMock>({
    id: 'nearby-count',
    title: 'strategic-nearby — what a list holds',
    note: 'Change the radius or the counts.',
    mock: { radius_km: 5, hosts: 3, venues: 6, creators: 1, communities: 2 },
    compute: (mock) => ({ Summary: nearbyCountText(t, { ...mock, total: mock.hosts + mock.venues + mock.creators + mock.communities }) }),
  }),
  defineDemo<LeadMock>({
    id: 'nearby-crm-status',
    title: 'strategic-nearby — is somebody working on this lead',
    note: 'Set in_progress to false, or clear crm_status for a partner who is not a CRM lead.',
    mock: { crm_status: 'Contacted', crm_tone: 'WARNING', in_progress: true, assigned_to: 'Asha' },
    compute: (mock) => ({ Status: nearbyCrmStatus(t, mock), Owner: nearbyOwnerText(t, mock) || 'nobody' }),
  }),
  defineDemo<NearbyAreaLike & { anchor: 'HOST' | 'VENUE' | 'COMMUNITY' }>({
    id: 'nearby-readiness',
    title: 'strategic-nearby — is this zone ready to run in',
    note: 'Raise a count to its target, or change the anchor to VENUE to see what its list opens on.',
    mock: { anchor: 'HOST', level: 7, levels: 12, hosts: 2, venues: 4, users: 60, target_hosts: 3, target_venues: 3, target_users: 100 },
    compute: (mock) => ({ Level: nearbyLevelText(t, mock), 'Held back by': nearbyShortText(t, mock), 'List opens on': defaultNearbyView(mock.anchor) }),
  }),
  defineDemo<PdfMock>({
    id: 'nearby-pdf',
    title: 'strategic-nearby — people found in a PDF',
    note: 'Make the file bigger than 5 MB, or set distance_km to null.',
    mock: { file: { name: 'leads.pdf', type: 'application/pdf', size: 240_000 }, person: { distance_km: 1.4, inside_radius: true, in_list: false } },
    compute: (mock) => ({ File: nearbyPdfProblem(t, mock.file) || 'can be read', Person: nearbyPdfPlaceText(t, mock.person) }),
  }),
];
