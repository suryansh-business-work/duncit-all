import type { ReactElement } from 'react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { act, render } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { vi } from 'vitest';
import { LIVE_TICKET, LIVE_TICKET_STATUS, MY_LIVE_ROLES } from '../queries';
import type { LivePod, LiveRoles } from '../liveRoleGroups';

export const livePod = (over: Partial<LivePod> = {}): LivePod => ({
  pod_id: 'pod-1',
  title: 'Sunday Badminton',
  image_url: null,
  ends_at: null,
  venue_name: 'Court House',
  space_name: 'Court 2',
  starts_at: '2026-08-30T12:30:00.000Z',
  guest_count: 10,
  attended_count: 3,
  guest_names: [],
  host: null,
  venue: null,
  club_admin: null,
  ...over,
});

export const NO_ROLES: LiveRoles = { hosting: [], venue: [], club_admin: [], attending: [] };

const contact = (value: LivePod['host']) =>
  value ? { __typename: 'LiveContact', name: value.name, phone: value.phone ?? null } : null;

const summary = (pod: LivePod) => ({
  __typename: 'LivePodSummary',
  ...pod,
  guest_names: pod.guest_names ?? [],
  host: contact(pod.host),
  venue: contact(pod.venue),
  club_admin: contact(pod.club_admin),
});

export const rolesMock = (roles: Partial<LiveRoles>, over: Partial<MockedResponse> = {}): MockedResponse => {
  const all = { ...NO_ROLES, ...roles };
  return {
    request: { query: MY_LIVE_ROLES },
    result: {
      data: {
        myLiveRoles: {
          __typename: 'MyLiveRoles',
          hosting: all.hosting.map(summary),
          venue: all.venue.map(summary),
          club_admin: all.club_admin.map(summary),
          attending: all.attending.map(summary),
        },
      },
    },
    ...over,
  } as MockedResponse;
};

export const ticket = (over: Record<string, unknown> = {}) => ({
  __typename: 'EventTicket',
  id: 'tkt-1',
  membership_id: 'pm-1',
  ticket_code: 'DUN-0001',
  status: 'VALID',
  venue_address: '12 MG Road',
  qr_token_image: 'data:image/png;base64,qr',
  ...over,
});

export const ticketMock = (value: unknown, over: Partial<MockedResponse> = {}): MockedResponse =>
  ({
    request: { query: LIVE_TICKET, variables: { podId: 'pod-1' } },
    result: { data: { myEventTicketForPod: value } },
    ...over,
  }) as MockedResponse;

export const statusMock = (status: string, over: Partial<MockedResponse> = {}): MockedResponse =>
  ({
    request: { query: LIVE_TICKET_STATUS, variables: { podId: 'pod-1' } },
    result: { data: { myEventTicketForPod: { __typename: 'EventTicket', id: 'tkt-1', status } } },
    ...over,
  }) as MockedResponse;

/** Where the last render ended up, path and query. */
export let lastLocation = '';
function LocationProbe() {
  const location = useLocation();
  lastLocation = `${location.pathname}${location.search}`;
  return null;
}

const theme = createTheme();

export const tree = (ui: ReactElement, mocks: readonly MockedResponse[] = []) => (
  <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[...mocks]}>
    <ThemeProvider theme={theme}>
      <MemoryRouter>
        {ui}
        <LocationProbe />
      </MemoryRouter>
    </ThemeProvider>
  </MockedProvider>
);

export const renderLive = (ui: ReactElement, mocks: readonly MockedResponse[] = []) => render(tree(ui, mocks));

/** Lets queued mock responses land; works under fake timers too. */
export const settle = async (ms = 0) => {
  await act(async () => {
    if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(ms || 1);
    else await new Promise((resolve) => setTimeout(resolve, ms));
  });
};

export const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
};
