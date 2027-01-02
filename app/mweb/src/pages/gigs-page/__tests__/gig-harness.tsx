import type { ReactNode } from 'react';
import { render } from '@testing-library/react';
import { ApolloClient, ApolloLink, InMemoryCache, Observable } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { MemoryRouter } from 'react-router';
import { ConfirmProvider } from '@duncit/dialogs';
import { GigSurfaceProvider, type GigSurfaceConfig } from '@duncit/gig-jobs';
import { vi } from 'vitest';

type Answer = (variables: Record<string, unknown>) => unknown;

export const gig = (over: Record<string, unknown> = {}) => ({
  id: 'g1',
  title: 'Photographer wanted',
  category_title: 'Photography & Videography',
  roles: ['Photographer'],
  event_type: 'EVENT',
  event_date: null,
  city: 'Lucknow',
  locality: 'Gomti Nagar',
  budget: 4000,
  openings: 2,
  status: 'OPEN',
  poster_role: 'HOST',
  poster_name: 'Asha',
  interest_count: 1,
  is_mine: false,
  viewer_interested: false,
  created_at: '2026-12-01T00:00:00.000Z',
  description: 'Two hours of candid shots',
  category_id: 'c1',
  location_id: 'loc1',
  location: 'Cafe One',
  contact: null,
  ...over,
});

export const CONTACT = { name: 'Asha', phone: '+91 99999 00000', email: 'asha@example.com' };

export const viewer = (over: Record<string, unknown> = {}) => ({
  poster_roles: ['HOST', 'VENUE_OWNER'],
  is_freelancer: true,
  default_contact: CONTACT,
  ...over,
});

const LOCATION = {
  id: 'loc1',
  location_name: 'Lucknow',
  country: 'India',
  country_code: 'IN',
  state: 'Uttar Pradesh',
  state_code: 'UP',
  city: 'Lucknow',
  location_pincode: '226010',
  location_zones: [{ zone_name: 'Gomti Nagar', zone_code: 'GN', pincode: '226010' }],
};

const DEFAULTS: Record<string, Answer> = {
  GigCategories: () => ({
    gigCategories: [
      { id: 'c1', title: 'Photography & Videography', examples: ['Photographer', 'Editor'] },
      { id: 'c2', title: 'Food & Catering', examples: ['Chef'] },
    ],
  }),
  GigViewer: () => ({ gigViewer: viewer() }),
  AdminLocations: () => ({ locations: [LOCATION] }),
  LocationPublicMapsKey: () => ({ publicClientConfig: { google_maps_api_key: '' } }),
  GigJobs: () => ({ gigJobs: { total: 1, rows: [gig()] } }),
  MyGigJobs: () => ({ myGigJobs: { total: 1, rows: [gig({ is_mine: true })] } }),
  GigJob: () => ({ gigJob: gig() }),
  GigJobContact: () => ({ gigJobContact: CONTACT }),
  GigJobInterests: () => ({ gigJobInterests: [] }),
  MyFreelancerProfile: () => ({ myFreelancerProfile: null }),
};

export const surfaceOf = (over: Partial<GigSurfaceConfig> = {}): GigSurfaceConfig => ({
  go: vi.fn(),
  openFreelancerProfile: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
  ...over,
});

/** A real Apollo client answered by operation name; `calls` is what was asked, in order. */
export function renderGig(
  ui: ReactNode,
  { answers = {}, surface = surfaceOf() }: { answers?: Record<string, Answer>; surface?: GigSurfaceConfig } = {},
) {
  const calls: { name: string; variables: Record<string, unknown> }[] = [];
  const table = { ...DEFAULTS, ...answers };
  const link = new ApolloLink(
    (operation) =>
      new Observable((observer) => {
        const name = operation.operationName ?? '';
        calls.push({ name, variables: operation.variables });
        Promise.resolve()
          .then(() => table[name](operation.variables))
          .then((data) => {
            observer.next({ data: data as Record<string, unknown> });
            observer.complete();
          })
          .catch((error: unknown) => observer.error(error));
      }),
  );
  const client = new ApolloClient({ link, cache: new InMemoryCache() });
  const view = render(
    <ApolloProvider client={client}>
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <MemoryRouter>
          <ConfirmProvider>
            <GigSurfaceProvider value={surface}>{ui}</GigSurfaceProvider>
          </ConfirmProvider>
        </MemoryRouter>
      </LocalizationProvider>
    </ApolloProvider>,
  );
  const asked = (name: string) => calls.filter((call) => call.name === name);
  return { ...view, surface, calls, asked };
}
