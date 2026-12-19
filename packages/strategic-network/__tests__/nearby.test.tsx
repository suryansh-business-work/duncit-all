import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TableQuerySnapshot } from '@duncit/table';
import { LeadNearby, NearbyMapping } from '../src';
import { FIND_NEARBY, MEASURE_NEARBY, NEARBY_CENTRES, NEARBY_FOR_LEAD, NEARBY_MAP, NEARBY_MAP_PINS, NEARBY_MATCHES_TABLE, NEARBY_SHORTLISTS, REFRESH_NEARBY } from '../src/nearby/nearbyQueries';
import type { NearbyMap } from '../src/types';
import { answer, asked, mutationOf, refetchOf, resetApollo } from './hooks-mock';
import { centre, centres, match, nearbyMap, neverMade, record } from './nearby-fixtures';
import { fetchArgs, reloadRows, rows, seen } from './table-mock';
import { en, renderWithProviders } from './testkit';

vi.mock('@apollo/client/react', async () => (await import('./hooks-mock')).hooks);
vi.mock('@duncit/table', async (load) => ({ ...(await load<object>()), ...(await import('./table-mock')).tableMock }));

// The map has its own tests; here it is what it is given and what it hands back.
const drawn = vi.hoisted(() => ({ props: null as null | Record<string, unknown> }));
vi.mock('../src/map/NetworkMap', () => ({
  default: (props: Record<string, unknown>) => {
    drawn.props = props;
    const { onSelect } = props as { onSelect: (id: string) => void };
    return (
      <div data-testid="map">
        <button type="button" onClick={() => onSelect('venue-1')}>
          pin
        </button>
      </div>
    );
  },
}));

const snapshot = { query: { page: 1, pageSize: 25, search: 'tap', sortBy: null, sortDir: 'asc', filters: [{ field: 'crm_status', op: 'in', values: ['Contacted'] }] }, total: 1 } as unknown as TableQuerySnapshot;
const PIN = { record_id: 'venue-1', entity_type: 'VENUE', name: 'The Taproom', lat: 19.14, lng: 72.84, distance_km: 1.4 };

beforeEach(() => {
  resetApollo();
  drawn.props = null;
  for (const mock of [fetchArgs, reloadRows]) mock.mockReset();
  rows.current = [match()] as never;
  answer(NEARBY_MAP, { data: { strategicNearbyMap: nearbyMap() } });
  answer(NEARBY_CENTRES, { data: { strategicNearbyCentres: centres() } });
  answer(NEARBY_MAP_PINS, { data: { strategicNearbyMapPins: { pins: [PIN], total: 1 } } });
  answer(NEARBY_MATCHES_TABLE, { data: { strategicNearbyMatchesTable: { rows: [match()] } } });
  answer(NEARBY_SHORTLISTS, { data: { strategicNearbyShortlists: [] } });
});

const open = (map?: NearbyMap) => {
  if (map) answer(NEARBY_MAP, { data: { strategicNearbyMap: map } });
  return renderWithProviders(<NearbyMapping tableId="test.nearby" anchorId="anchor-1" />);
};
const showTable = () => act(() => seen.current?.onQueryChange(snapshot));
const press = (testId: string) => userEvent.click(screen.getByTestId(testId));
const answerMutation = (document: Parameters<typeof mutationOf>[0], data: unknown) => mutationOf(document).mockResolvedValue({ data });

describe('a list as it stands', () => {
  it('says what it is measured from, how many are inside, and when it is made again', () => {
    open();
    expect(screen.getByTestId('nearby-centre')).toHaveTextContent('Measured from: Clay Cafe, 4 Link Road, Andheri West, Mumbai (Past event venue, 3 pods)');
    const summary = screen.getByTestId('nearby-summary');
    expect(summary).toHaveTextContent('2 within 5 km. Hosts 0, venues 1, creators 1, communities 0');
    expect(summary).toHaveTextContent(en('strategic.nearby.inProgressCount', { count: 1 }));
    expect(summary).toHaveTextContent(/Updated .* by Ravi\. Next automatic update/);
    expect(summary).not.toHaveTextContent(en('strategic.nearby.truncated'));
    expect(screen.queryByTestId('find-nearby-form')).toBeNull();
    expect(asked.has(NEARBY_CENTRES)).toBe(false);
  });

  it('leaves out what does not apply: nobody on a lead, no next update, a centre without a name', () => {
    open(nearbyMap({ in_progress: 0, next_refresh_at: null, truncated: true, centre: centre({ label: '', address: '', is_private: true }) }));
    const summary = screen.getByTestId('nearby-summary');
    expect(summary).not.toHaveTextContent(/being worked on/i);
    expect(summary).not.toHaveTextContent(/Next automatic update/);
    expect(summary).toHaveTextContent(en('strategic.nearby.truncated'));
    expect(screen.getByTestId('nearby-centre')).toHaveTextContent('Measured from: Private address, Mumbai');
  });

  it('links to the partner inside Strategic Onboarding', () => {
    open();
    expect(screen.getByRole('link', { name: en('strategic.anchor.openPartner') })).toHaveAttribute('href', record().partner_url);
    expect(screen.queryByRole('link', { name: en('strategic.anchor.openHere') })).toBeNull();
  });

  it('waits for the list, and says so when it cannot be read', () => {
    answer(NEARBY_MAP, { loading: true });
    const view = open();
    expect(screen.getByRole('status')).toBeInTheDocument();
    view.unmount();
    answer(NEARBY_MAP, { error: new Error('Offline') });
    open();
    expect(screen.getByTestId('query-guard-error')).toHaveTextContent('Offline');
  });
});

describe('finding', () => {
  it('opens on the addresses for a record nobody searched around, and looks around the one picked', async () => {
    open(neverMade());
    expect(screen.queryByTestId('table')).toBeNull();
    expect(screen.queryByTestId('nearby-change')).toBeNull();
    answerMutation(FIND_NEARBY, { findStrategicNearby: nearbyMap({ anchor: record({ id: 'merged-1' }), radius_km: 10 }) });
    await userEvent.click(screen.getByRole('radio', { name: /Versova/ }));
    await press('nearby-radius-10');
    await press('find-nearby');
    expect(mutationOf(FIND_NEARBY)).toHaveBeenCalledWith({
      variables: { input: { anchor_id: 'anchor-1', centre_key: 'home-1', radius_km: 10, types: ['HOST', 'VENUE', 'CREATOR', 'COMMUNITY'], category_ids: [] } },
    });
    expect(await screen.findByText(en('strategic.nearby.found', { count: 2 }))).toBeInTheDocument();
    expect(screen.queryByTestId('find-nearby-form')).toBeNull();
    expect(screen.getByTestId('table')).toBeInTheDocument();
    // The lead's record became its partner's: everything after asks for the new one.
    expect(fetchArgs.mock.lastCall?.[3]).toEqual({ extraVariables: { anchor_id: 'merged-1' } });
  });

  it('says the location must be verified when the address cannot be placed, and keeps the form open', async () => {
    open(neverMade());
    answerMutation(FIND_NEARBY, { findStrategicNearby: neverMade({ status: 'UNRESOLVED' }) });
    await press('find-nearby');
    expect(await screen.findByTestId('nearby-unverified')).toHaveTextContent('Location verification required');
    expect(screen.getByTestId('find-nearby-form')).toBeInTheDocument();
    expect(screen.queryByTestId('table')).toBeNull();
  });

  it('changes the address of a list that exists, and can be closed without searching', async () => {
    open();
    await press('nearby-change');
    expect(screen.getByRole('radio', { name: /Clay Cafe/ })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: en('strategic.cancel') }));
    expect(screen.queryByTestId('find-nearby-form')).toBeNull();
    expect(mutationOf(FIND_NEARBY)).not.toHaveBeenCalled();
  });

  it('reads Instagram again on request, and says why the addresses cannot be read', async () => {
    const view = open(neverMade());
    await press('nearby-instagram-again');
    expect(refetchOf(NEARBY_CENTRES)).toHaveBeenCalledWith({ anchor_id: 'anchor-1', refresh: true });
    view.unmount();
    answer(NEARBY_CENTRES, { error: new Error('Busy') });
    open(neverMade());
    expect(screen.getByTestId('query-guard-error')).toHaveTextContent('Busy');
    expect(asked.get(NEARBY_CENTRES)).toMatchObject({ fetchPolicy: 'no-cache' });
  });

  it('waits for the addresses, and keeps them on screen while Instagram is read again', () => {
    answer(NEARBY_CENTRES, { loading: true });
    const view = open(neverMade());
    expect(screen.queryByTestId('find-nearby-form')).toBeNull();
    expect(screen.getByRole('status')).toBeInTheDocument();
    view.unmount();
    answer(NEARBY_CENTRES, { loading: true, data: { strategicNearbyCentres: centres() } });
    open(neverMade());
    expect(screen.getByTestId('find-nearby-form')).toBeInTheDocument();
    expect(screen.getByTestId('nearby-instagram-again')).toBeDisabled();
  });

  it('keeps what was there when the search fails', async () => {
    open(neverMade());
    mutationOf(FIND_NEARBY).mockRejectedValue(new Error('Google Maps did not answer'));
    await press('find-nearby');
    expect(await screen.findByText('Google Maps did not answer')).toBeInTheDocument();
    expect(screen.getByTestId('find-nearby-form')).toBeInTheDocument();
  });

  it('makes the list again from the CRM', async () => {
    open();
    answerMutation(REFRESH_NEARBY, { refreshStrategicNearby: nearbyMap({ total: 7, venues: 6 }) });
    await press('nearby-refresh');
    expect(await screen.findByText(en('strategic.nearby.refreshDone'))).toBeInTheDocument();
    expect(screen.getByTestId('nearby-summary')).toHaveTextContent('7 within 5 km');
    expect(reloadRows).toHaveBeenCalled();
  });
});

describe('the map and the table', () => {
  it('show the same matches around the address, in the radius', () => {
    open();
    expect(screen.queryByTestId('map')).toBeNull();
    showTable();
    expect(asked.get(NEARBY_MAP_PINS)?.variables).toEqual({ anchor_id: 'anchor-1', query: { search: 'tap', filters: [{ field: 'crm_status', op: 'in', value: null, values: ['Contacted'] }] } });
    expect(drawn.props).toMatchObject({
      anchor: { name: 'Asha Pottery', lat: 19.13, lng: 72.83 },
      radiusKm: 5,
      centreLabel: 'Search centre',
      types: ['HOST', 'VENUE', 'CREATOR', 'COMMUNITY'],
      network: { total: 1, unplaced: 0, truncated: false, nodes: [{ distance_km: 1.4, entity: { id: 'venue-1', entity_type: 'VENUE', name: 'The Taproom', location_precision: null } }] },
    });
  });

  it('say when the map holds fewer pins than the list, and draw nothing before the pins arrive', () => {
    answer(NEARBY_MAP_PINS, { data: { strategicNearbyMapPins: { pins: [PIN], total: 9 } } });
    const view = open();
    showTable();
    expect(drawn.props).toMatchObject({ network: { truncated: true } });
    view.unmount();
    answer(NEARBY_MAP_PINS, { loading: true });
    open(nearbyMap({ centre: null }));
    showTable();
    expect(drawn.props).toMatchObject({ network: undefined, anchor: { name: 'Asha Pottery' } });
  });

  it('hide and show the map', async () => {
    open();
    showTable();
    await press('nearby-toggle-map');
    expect(screen.queryByTestId('map')).toBeNull();
    expect(screen.getByTestId('nearby-toggle-map')).toHaveTextContent('Show map');
    await press('nearby-toggle-map');
    expect(screen.getByTestId('map')).toBeInTheDocument();
  });

  it('open the same match, with three kinds of distance, its CRM side and why it scored so', async () => {
    open();
    showTable();
    await userEvent.click(screen.getByRole('button', { name: 'pin' }));
    const card = screen.getByTestId('nearby-selected');
    expect(asked.get(NEARBY_MATCHES_TABLE)?.variables).toEqual({ anchor_id: 'anchor-1', query: { page: 1, page_size: 1, filters: [{ field: 'record_id', op: 'eq', value: 'venue-1' }] } });
    expect(card).toHaveTextContent('Straight-line distance1.4 km');
    expect(card).toHaveTextContent('WalkingNot measured');
    expect(card).toHaveTextContent('Being worked on: Ravi');
    expect(card).toHaveTextContent(en('strategic.nearby.rules', { vars: { version: 3 } }));
    expect(within(card).getByTestId('strategic-factor-distance')).toHaveTextContent('20 of 25');
    expect(screen.getByTestId('row-venue-1')).toHaveAttribute('style', expect.stringContaining('background-color'));
    await userEvent.click(within(card).getByRole('button', { name: en('strategic.selected.clear') }));
    expect(screen.queryByTestId('nearby-selected')).toBeNull();
    expect(screen.getByTestId('row-venue-1')).not.toHaveAttribute('style', expect.stringContaining('background-color'));
    await userEvent.click(screen.getByRole('button', { name: 'open row' }));
    expect(screen.getByTestId('nearby-selected')).toBeInTheDocument();
  });

  it('keep a place for the chosen match while it is read', async () => {
    answer(NEARBY_MATCHES_TABLE, { loading: true });
    open();
    await press('nearby-row-venue-1');
    expect(screen.getByTestId('nearby-selected').querySelector('.MuiSkeleton-root')).not.toBeNull();
    expect(screen.getByTestId('nearby-selected')).not.toHaveTextContent(en('strategic.nearby.outside'));
  });

  it('say a chosen match is outside now, and what went wrong when it cannot be read', async () => {
    answer(NEARBY_MATCHES_TABLE, { data: { strategicNearbyMatchesTable: { rows: [] } } });
    const view = open();
    await press('nearby-row-venue-1');
    expect(screen.getByTestId('nearby-selected')).toHaveTextContent(en('strategic.nearby.outside'));
    view.unmount();
    answer(NEARBY_MATCHES_TABLE, { error: new Error('Timed out') });
    open();
    await press('nearby-row-venue-1');
    expect(screen.getByTestId('query-guard-error')).toHaveTextContent('Timed out');
  });

  it('show a partner that is not a CRM lead, its follow-up, and other leads of the same business', async () => {
    const partner = match({
      crm_status: '',
      crm_tone: '',
      crm_url: null,
      in_progress: false,
      assigned_to: '',
      has_contact: false,
      last_activity_at: null,
      next_follow_up_at: '2026-12-25T10:00:00.000Z',
      partner_url: 'https://onboarding.example.com/venues/1',
      other_leads: 2,
    });
    rows.current = [partner] as never;
    answer(NEARBY_MATCHES_TABLE, { data: { strategicNearbyMatchesTable: { rows: [partner] } } });
    open();
    expect(screen.getByTestId('cell-crm_status')).toHaveTextContent('Not in CRM');
    expect(screen.getByTestId('cell-has_contact')).toHaveTextContent('Not known');
    expect(screen.getByTestId('cell-in_progress')).toHaveTextContent('No');
    await press('nearby-row-venue-1');
    const card = screen.getByTestId('nearby-selected');
    expect(card).toHaveTextContent(en('strategic.nearby.otherLeads', { count: 2 }));
    expect(card).toHaveTextContent('Next follow-up');
    expect(within(card).queryByTestId('nearby-selected-contact')).toBeNull();
    expect(within(card).getByRole('link', { name: en('strategic.anchor.openPartner') })).toBeInTheDocument();
  });
});

describe('the columns', () => {
  it('filter by what the list itself has: its stages and categories', () => {
    open();
    const column = (field: string) => seen.current?.columns.find((one) => one.field === field) as unknown as { options: Array<{ value: string; label: string }>; type: string };
    expect(column('crm_status').options.map((option) => option.value)).toEqual(['Contacted', 'New']);
    expect(column('category').options.map((option) => option.value)).toEqual(['Cafe', 'Workshops']);
    expect(column('entity_type').options.map((option) => option.label)).toEqual(['Host', 'Venue', 'Creator', 'Community']);
    expect(column('onboarding_status').options).toHaveLength(3);
    expect(column('in_progress').type).toBe('boolean');
  });

  it('show the CRM as it is now beside where the match is', () => {
    open();
    const cell = (field: string) => screen.getByTestId(`cell-${field}`);
    expect(cell('crm_status')).toHaveAttribute('data-value', 'Contacted');
    expect(cell('crm_status')).toHaveTextContent('Being worked on: Ravi');
    expect(within(cell('crm_status')).getByRole('link')).toHaveAttribute('href', 'https://crm.example.com/leads/9');
    expect(cell('distance_km')).toHaveAttribute('data-value', '1.4 km');
    expect(cell('entity_type')).toHaveAttribute('data-value', 'Venue');
    expect(cell('onboarding_status')).toHaveAttribute('data-value', 'Not onboarded');
    expect(cell('in_progress')).toHaveAttribute('data-value', 'Yes');
    expect(cell('city')).toHaveAttribute('data-value', '7 Test Street, Andheri West, Mumbai');
    expect(cell('driving_minutes')).toHaveAttribute('data-value', expect.stringContaining('2.1 km'));
  });
});

describe('somebody who may only read', () => {
  it('sees the list, the map and the shortlists, and is offered nothing that writes or opens contacts', async () => {
    open(nearbyMap({ can_manage: false }));
    for (const id of ['nearby-change', 'nearby-refresh', 'nearby-import', 'strategic-export', 'cell-has_contact']) expect(screen.queryByTestId(id)).toBeNull();
    expect(seen.current?.selection).toBeUndefined();
    await userEvent.click(screen.getByTestId('row-actions-menu'));
    expect(screen.queryByTestId('row-actions-menu-contact')).toBeNull();
    expect(screen.queryByTestId('row-actions-menu-measure')).toBeNull();
    await userEvent.click(screen.getByTestId('row-actions-menu-map'));
    const card = screen.getByTestId('nearby-selected');
    expect(within(card).queryByTestId('nearby-selected-contact')).toBeNull();
    expect(within(card).queryByTestId('nearby-selected-measure')).toBeNull();
  });

  it('is told when no list has been made, without reading any address', () => {
    open(neverMade({ can_manage: false }));
    expect(screen.getByTestId('nearby-summary')).toHaveTextContent(en('strategic.nearby.readOnlyNever'));
    expect(asked.has(NEARBY_CENTRES)).toBe(false);
  });

  it('sees a shortlist without a way to delete it', async () => {
    answer(NEARBY_SHORTLISTS, { data: { strategicNearbyShortlists: [{ id: 'list-1', name: 'July', note: '', created_by: 'Ravi', created_at: '2026-12-18T10:00:00.000Z', records: [] }] } });
    open(nearbyMap({ can_manage: false }));
    await press('nearby-shortlists');
    expect(within(screen.getByTestId('shortlist-list-1')).queryByRole('button')).toBeNull();
  });
});

describe('a CRM lead', () => {
  const openLead = () => renderWithProviders(<LeadNearby tableId="test.lead" leadType="CREATOR_LEAD" leadId="lead-5" toolbar={<button type="button">mine</button>} />);

  it('reads its own list, links home and keeps what a search found', async () => {
    answer(NEARBY_FOR_LEAD, { data: { strategicNearbyForLead: nearbyMap() } });
    openLead();
    expect(asked.get(NEARBY_FOR_LEAD)?.variables).toEqual({ lead_type: 'CREATOR_LEAD', lead_id: 'lead-5' });
    expect(screen.getByRole('link', { name: en('strategic.anchor.openHere') })).toHaveAttribute('href', record().onboarding_url);
    expect(screen.getByRole('button', { name: 'mine' })).toBeInTheDocument();
    answerMutation(REFRESH_NEARBY, { refreshStrategicNearby: nearbyMap({ total: 4 }) });
    await press('nearby-refresh');
    expect(await screen.findByText(/4 within 5 km/)).toBeInTheDocument();
    expect(mutationOf(MEASURE_NEARBY)).not.toHaveBeenCalled();
  });

  it('waits, and says why it cannot be read', () => {
    answer(NEARBY_FOR_LEAD, { loading: true });
    const view = openLead();
    expect(screen.getByRole('status')).toBeInTheDocument();
    view.unmount();
    answer(NEARBY_FOR_LEAD, { error: new Error('No such lead') });
    openLead();
    expect(screen.getByTestId('query-guard-error')).toHaveTextContent('No such lead');
  });
});
