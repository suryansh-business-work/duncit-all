import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import { renderWithProviders } from '../../../__tests__/render';
import { scriptedLink, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../../../__tests__/groupC-link';
import VenuePlansPage from '../../venue-plans-page';
import VenueSmartPosPage from '../../venue-smart-pos-page/VenueSmartPosPage';
import VenueSmartCameraPage from '../../venue-smart-cameras-page/VenueSmartCameraPage';
import VenueSmartCamerasPage from '../../venue-smart-cameras-page/VenueSmartCamerasPage';
import VenueSmartDevicesPage from '../../venue-smart-devices-page/VenueSmartDevicesPage';
import VenueSmartInsightsPage from '../../venue-smart-insights-page/VenueSmartInsightsPage';
import VenueSmartLiveDeskPage from '../../venue-smart-live-desk-page/VenueSmartLiveDeskPage';
import VenueSmartReputationPage from '../../venue-smart-reputation-page/VenueSmartReputationPage';
import VenueSmartTablePage from '../../venue-smart-tables-page/VenueSmartTablePage';
import VenueSmartTablesPage from '../../venue-smart-tables-page/VenueSmartTablesPage';
import { useVenueSmartHost } from '../useVenueSmartHost';

const venues = {
  myVenues: [{ __typename: 'Venue', id: 'venue-1', venue_name: 'Blue Kettle', city: 'Pune', status: 'APPROVED', offers_food: true }],
};

const flags = (...on: VenueSmartFlagKey[]) => ({
  publicFeatureFlags: Object.values(VENUE_SMART_FLAGS).map((key) => ({ __typename: 'PublicFeatureFlag', key, enabled: on.includes(key) })),
});

const planStatus = {
  __typename: 'VenuePlanStatus',
  venue_id: 'venue-1',
  plan: 'FREE',
  status: 'FREE',
  features: [],
  starts_at: null,
  ends_at: null,
  days_left: null,
  last_plan: null,
  requested_plan: null,
  payment_pending: false,
};

interface Mount {
  route: string;
  path?: string;
  on?: VenueSmartFlagKey[];
  answers?: Record<string, ScriptedAnswer>;
  sent?: SentOperation[];
}

const mount = (ui: ReactElement, { route, path, on = [], answers = {}, sent = [] }: Mount) =>
  renderWithProviders(ui, { route, path, link: scriptedLink({ VenueFoodOrderVenues: venues, PublicFeatureFlags: flags(...on), ...answers }, sent) });

afterEach(() => {
  cleanup();
});

describe('Venue Smart pages on the Partners console', () => {
  it.each([
    ['Tables', <VenueSmartTablesPage key="tables" />, '/venues/smart/tables', 'venue-smart-tables'],
    ['Devices', <VenueSmartDevicesPage key="devices" />, '/venues/smart/devices', 'venue-smart-devices'],
    ['Cameras', <VenueSmartCamerasPage key="cameras" />, '/venues/smart/cameras', 'venue-smart-cameras'],
    ['Reports', <VenueSmartInsightsPage key="insights" />, '/venues/smart/insights', 'venue-smart-insights'],
    ['Live Desk', <VenueSmartLiveDeskPage key="live-desk" />, '/venues/smart/live-desk', 'venue-smart-live-desk'],
    ['Reviews & ratings', <VenueSmartReputationPage key="reputation" />, '/venues/smart/reputation', 'venue-smart-reputation'],
  ])('%s: the header, the venue picker, then the tool for the picked venue', async (title, ui, route, testId) => {
    mount(ui, { route });
    expect(screen.getByTestId(`${testId}-page`)).toBeTruthy();
    expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    // Every flag is off here, so the tool, mounted for Blue Kettle, shows its calm notice.
    expect(await screen.findByTestId(`${testId}-off`)).toBeTruthy();
    expect(screen.getByTestId('venue-picker')).toHaveProperty('value', 'venue-1');
  });

  it('a tool the venue’s plan lacks: names the plan and leads to the plans page', async () => {
    const sent: SentOperation[] = [];
    mount(<VenueSmartPosPage />, {
      route: '/venues/smart/pos',
      on: [VENUE_SMART_FLAGS.POS],
      answers: { VenuePlanStatus: { venuePlanStatus: planStatus } },
      sent,
    });
    expect((await screen.findByTestId('plan-locked')).textContent).toContain('This is part of the Smart plan');
    expect(sent.find((op) => op.name === 'VenuePlanStatus')?.variables).toEqual({ venue_id: 'venue-1' });
    fireEvent.click(screen.getByRole('button', { name: 'See plans' }));
    expect(screen.getByTestId('location').textContent).toContain('/venues/plans');
  });

  it('Plans: the picked venue’s plan, with this console’s own address for its POS link', async () => {
    mount(<VenuePlansPage />, {
      route: '/venues/plans',
      answers: {
        VenuePlanList: { venuePlans: [] },
        VenuePlanStatus: { venuePlanStatus: planStatus },
        VenuePlanPayments: { venuePlanPurchases: [] },
      },
    });
    expect(screen.getByRole('heading', { name: 'Plans' })).toBeTruthy();
    expect((await screen.findByTestId('plan-status')).textContent).toContain('Free');
    expect(screen.getByRole('link', { name: `${globalThis.location.origin}/venues/smart/pos?venue=venue-1` })).toBeTruthy();
  });

  it('says why the venues did not load, and mounts no tool', async () => {
    mount(<VenueSmartTablesPage />, { route: '/venues/smart/tables', answers: { VenueFoodOrderVenues: new Error('Venues are down') } });
    expect((await screen.findByTestId('venue-smart-tables-venues-error')).textContent).toContain('Venues are down');
    expect(screen.queryByTestId('venue-smart-tables-off')).toBeNull();
  });

  it('opens one table from its route, with Back to the floor plan', async () => {
    const sent: SentOperation[] = [];
    mount(<VenueSmartTablePage />, {
      route: '/venues/smart/tables/t-9',
      path: '/venues/smart/tables/:id',
      on: [VENUE_SMART_FLAGS.TABLES],
      answers: { VenueSmartTable: STAY_PENDING },
      sent,
    });
    expect((screen.getByTestId('venue-smart-table-back')).getAttribute('href')).toBe('/venues/smart/tables');
    expect((screen.getByTestId('venue-smart-table-back')).textContent).toContain('Back to tables');
    await waitFor(() => expect(sent.find((op) => op.name === 'VenueSmartTable')?.variables).toEqual({ id: 't-9' }));
  });

  it('opens one camera from its route, with Back to the cameras', async () => {
    const sent: SentOperation[] = [];
    mount(<VenueSmartCameraPage />, {
      route: '/venues/smart/cameras/cam-4',
      path: '/venues/smart/cameras/:id',
      on: [VENUE_SMART_FLAGS.NETWORK_CAMERAS],
      answers: { VenueSmartCamera: STAY_PENDING },
      sent,
    });
    expect((screen.getByTestId('venue-smart-camera-back')).getAttribute('href')).toBe('/venues/smart/cameras');
    await waitFor(() => expect(sent.find((op) => op.name === 'VenueSmartCamera')?.variables).toEqual({ id: 'cam-4' }));
  });

  it('Reviews & ratings: reads the section from the URL and clears what Google’s sign-in said once the tool has seen it', async () => {
    const sent: SentOperation[] = [];
    mount(<VenueSmartReputationPage />, {
      route: '/venues/smart/reputation?venue=venue-1&selectedtab=approvals&google=failed&error=Access%20denied',
      on: [VENUE_SMART_FLAGS.REPUTATION],
      answers: {
        VenuePlanStatus: { venuePlanStatus: { ...planStatus, plan: 'SMART', status: 'ACTIVE', features: [VENUE_SMART_FLAGS.REPUTATION] } },
        VenueReputationSettings: {
          venueReputationSettings: {
            __typename: 'VenueReputationSettings',
            venue_id: 'venue-1',
            google_place_id: '',
            ai_enabled: false,
            brand_voice: '',
            reply_style: 'FRIENDLY',
            complaints_enabled: true,
          },
        },
        VenueReputationReplies: STAY_PENDING,
      },
      sent,
    });
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/venues/smart/reputation?venue=venue-1&selectedtab=approvals'));
    expect(screen.getByRole('tab', { name: 'Approvals' }).getAttribute('aria-selected')).toBe('true');
    await waitFor(() => expect(sent.find((op) => op.name === 'VenueReputationReplies')?.variables).toEqual({ venue_id: 'venue-1', status: 'PENDING_APPROVAL' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Review QR' }));
    expect(screen.getByTestId('location').textContent).toBe('/venues/smart/reputation?venue=venue-1&selectedtab=links');
  });

  it('reads an empty id when the route carries none', async () => {
    const sent: SentOperation[] = [];
    mount(<VenueSmartTablePage />, { route: '/venues/smart/tables', on: [VENUE_SMART_FLAGS.TABLES], answers: { VenueSmartTable: STAY_PENDING }, sent });
    await waitFor(() => expect(sent.find((op) => op.name === 'VenueSmartTable')?.variables).toEqual({ id: '' }));
  });
});

function Goes() {
  const { onNavigate } = useVenueSmartHost();
  return (
    <>
      <button type="button" onClick={() => onNavigate({ to: 'camera', id: 'cam 1' })}>
        Camera
      </button>
      <button type="button" onClick={() => onNavigate({ to: 'devices' })}>
        Devices
      </button>
    </>
  );
}

describe('useVenueSmartHost', () => {
  it('sends a tool link to the console route for that place', () => {
    renderWithProviders(<Goes />, { route: '/venues/smart/tables', link: scriptedLink({}) });
    fireEvent.click(screen.getByRole('button', { name: 'Camera' }));
    expect((screen.getByTestId('location')).textContent).toContain('/venues/smart/cameras/cam%201');
    fireEvent.click(screen.getByRole('button', { name: 'Devices' }));
    expect((screen.getByTestId('location')).textContent).toContain('/venues/smart/devices');
  });
});
