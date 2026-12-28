import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import AmenitiesPage from './AmenitiesPage';
import FoodSettingsPage from './FoodSettingsPage';
import OpeningHoursPage from './OpeningHoursPage';
import TypeCapacityPage from './TypeCapacityPage';
import { MY_VENUE, MY_VENUES, REGISTRATION_CONFIG } from '@duncit/venue-registration';
import { sectionConfig } from '../register-venue-page/sections/__tests__/sectionHarness';
import { shapeOf } from '../../__tests__/doc-shape';
import { renderWithProviders } from '../../__tests__/render';
import { recordNotices } from '../../__tests__/groupC-notices';
import { scriptedLink, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../../__tests__/groupC-link';

let notices: ReturnType<typeof recordNotices>;
beforeEach(() => {
  globalThis.localStorage.clear();
  notices = recordNotices();
});
afterEach(() => {
  notices.stop();
  cleanup();
});

const listed = (status: string) =>
  shapeOf(MY_VENUES, {
    myVenues: [
      {
        __typename: 'Venue',
        id: 'v1',
        status,
        venue_name: 'Cafe Mocha',
        settings: { operating_hours: { open: '09:00', close: '22:00' }, weekly_off_days: [1], holidays: [] },
      },
    ],
  });

const detail = (status: string, over: Record<string, unknown> = {}) =>
  shapeOf(MY_VENUE, {
    me: { email: 'owner@duncit.com' },
    myVenue: {
      id: 'v1',
      status,
      venue_name: 'Cafe Mocha',
      owner_name: 'Asha Rao',
      venue_type: 'Cafe',
      capacity_items: [{ label: 'Main hall', capacity: 30 }],
      amenities: ['Wi-Fi'],
      facilities: [],
      security: [],
      ...over,
    },
  });

const config = shapeOf(REGISTRATION_CONFIG, { venueRegistrationConfig: sectionConfig });

const mount = (
  ui: React.ReactElement,
  status = 'APPROVED',
  answers: Record<string, ScriptedAnswer> = {},
  sent: SentOperation[] = [],
  over: Record<string, unknown> = {},
) =>
  renderWithProviders(ui, {
    route: '/venues/setup',
    link: scriptedLink(
      {
        MyVenues: listed(status),
        MyVenue: detail(status, over),
        VenueRegistrationConfig: config,
        UpdateVenueSetup: { updateVenueSetup: { __typename: 'Venue', id: 'v1' } },
        ...answers,
      },
      sent,
    ),
  });

const setupWrites = (sent: SentOperation[]) => sent.filter((op) => op.name === 'UpdateVenueSetup');
const chip = (name: string) => screen.getByRole('button', { name });

describe('Amenities & Security setup page', () => {
  it('saves only the three chip lists for the venue, refreshes the venue and confirms', async () => {
    const sent: SentOperation[] = [];
    mount(<AmenitiesPage />, 'APPROVED', {}, sent);
    const save = await screen.findByTestId('venue-amenities-save');
    expect(save.hasAttribute('disabled')).toBe(true);
    expect(chip('Wi-Fi').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(chip('AC'));
    fireEvent.click(save);

    await waitFor(() => expect(notices.notices.map((n) => n.message)).toContain('Saved.'));
    expect(setupWrites(sent)).toEqual([
      {
        name: 'UpdateVenueSetup',
        variables: { venue_id: 'v1', input: { amenities: ['Wi-Fi', 'AC'], facilities: [], security: [] } },
      },
    ]);
    // One read on open, one after the save.
    expect(sent.filter((op) => op.name === 'MyVenue').length).toBeGreaterThanOrEqual(2);
  });

  it('shows the server message and confirms nothing when the save is refused', async () => {
    mount(<AmenitiesPage />, 'APPROVED', { UpdateVenueSetup: new Error('Venue is under review') });
    fireEvent.click(await screen.findByRole('button', { name: 'AC' }));
    fireEvent.click(screen.getByTestId('venue-amenities-save'));
    expect(await screen.findByText('Venue is under review')).toBeTruthy();
    expect(notices.notices).toHaveLength(0);
  });

  it('falls back to its own words when the server gives no message', async () => {
    mount(<AmenitiesPage />, 'APPROVED', { UpdateVenueSetup: new Error('') });
    fireEvent.click(await screen.findByRole('button', { name: 'AC' }));
    fireEvent.click(screen.getByTestId('venue-amenities-save'));
    expect(await screen.findByText('Could not save. Try again.')).toBeTruthy();
  });

  it('says the venue could not be loaded when its read fails', async () => {
    mount(<AmenitiesPage />, 'APPROVED', { MyVenue: new Error('boom') });
    expect(await screen.findByText('Could not load this venue. Try again.')).toBeTruthy();
    expect(screen.queryByTestId('venue-amenities')).toBeNull();
  });

  it('says the venue could not be loaded when the server has no such venue', async () => {
    mount(<AmenitiesPage />, 'APPROVED', { MyVenue: shapeOf(MY_VENUE, { me: { email: 'o@duncit.com' } }) });
    expect(await screen.findByText('Could not load this venue. Try again.')).toBeTruthy();
  });

  it('shows the server message when the venue list cannot be read', async () => {
    mount(<AmenitiesPage />, 'APPROVED', { MyVenues: new Error('Venues are unavailable') });
    expect(await screen.findByText('Venues are unavailable')).toBeTruthy();
    expect(screen.queryByTestId('venue-amenities')).toBeNull();
  });

  it('says the venue could not be loaded when the registration config fails', async () => {
    mount(<AmenitiesPage />, 'APPROVED', { VenueRegistrationConfig: new Error('config down') });
    expect(await screen.findByText('Could not load this venue. Try again.')).toBeTruthy();
  });

  it('keeps the spinner while only the registration config is still loading', async () => {
    mount(<AmenitiesPage />, 'APPROVED', { VenueRegistrationConfig: STAY_PENDING });
    await waitFor(() => expect(screen.getByTestId('venue-amenities-page')).toBeTruthy());
    await waitFor(() => expect(screen.getByRole('progressbar')).toBeTruthy());
    expect(screen.queryByTestId('venue-amenities')).toBeNull();
  });

  it('shows a spinner while the venue is loading', async () => {
    mount(<AmenitiesPage />, 'APPROVED', { MyVenue: STAY_PENDING });
    await screen.findByTestId('venue-amenities-page');
    expect(await screen.findByRole('progressbar')).toBeTruthy();
    expect(screen.queryByTestId('venue-amenities')).toBeNull();
  });
});

describe('Type & Capacity setup page', () => {
  const space = { label: 'Table 5', capacity: 4, kind: 'TABLE', kind_other: '', photo_url: '', ai_enabled: false, table_id: 't5' };
  const spaces = (status: string, venue_type = 'Cafe', rows = [space]) => ({
    VenueSpaces: { myVenue: { __typename: 'Venue', id: 'v1', status, venue_type, capacity_items: rows } },
    VenueSpacesConfig: {
      venueRegistrationConfig: {
        __typename: 'VenueRegistrationConfig',
        venue_types: ['Cafe'],
        capacity_item_limit: 50,
        space_kinds: ['TABLE', 'HALL', 'OTHER'],
        space_kind_other_max_length: 40,
        space_label_max_length: 80,
        space_capacity_max: 1000,
        table_label_max_length: 20,
        table_seats_max: 50,
      },
    },
  });

  it('shows the picked venue’s spaces and leaves the opening hours to their own page', async () => {
    mount(<TypeCapacityPage />, 'APPROVED', spaces('APPROVED'));
    expect(await screen.findByText('Table 5')).toBeTruthy();
    expect(screen.queryByTestId('opening-hours')).toBeNull();
    expect(screen.getByRole('combobox', { name: /Venue type/ }).getAttribute('aria-disabled')).toBe('true');
  });

  it('turns a table’s AI on with a save of the spaces only', async () => {
    const sent: SentOperation[] = [];
    mount(
      <TypeCapacityPage />,
      'APPROVED',
      {
        ...spaces('APPROVED'),
        UpdateVenueSpaces: {
          updateVenueSetup: { __typename: 'Venue', id: 'v1', status: 'APPROVED', venue_type: 'Cafe', capacity_items: [{ ...space, ai_enabled: true }] },
        },
      },
      sent,
    );
    fireEvent.click(await screen.findByRole('switch'));
    await waitFor(() => expect(sent.filter((op) => op.name === 'UpdateVenueSpaces')).toHaveLength(1));
    const [write] = sent.filter((op) => op.name === 'UpdateVenueSpaces');
    expect(write.variables).toMatchObject({ venue_id: 'v1', input: { capacity_items: [{ label: 'Table 5', capacity: 4, ai_enabled: true }] } });
    expect((write.variables as { input: object }).input).not.toHaveProperty('venue_type');
  });
});

describe('Opening hours setup page', () => {
  it('shows the picked venue’s hours, saves a new day off and reads the venues again', async () => {
    const sent: SentOperation[] = [];
    mount(<OpeningHoursPage />, 'DRAFT', { UpdateVenueSettings: { updateVenueSettings: { __typename: 'Venue', id: 'v1' } } }, sent);
    fireEvent.click(await screen.findByTestId('opening-hours-off-2'));
    fireEvent.click(screen.getByTestId('opening-hours-save'));
    await waitFor(() => expect(sent.filter((op) => op.name === 'MyVenues').length).toBeGreaterThanOrEqual(2));
    const write = sent.find((op) => op.name === 'UpdateVenueSettings');
    expect(write?.variables).toMatchObject({
      venue_doc_id: 'v1',
      input: { operating_hours: { open: '09:00', close: '22:00' }, weekly_off_days: [1, 2] },
    });
  });
});

describe('Food Settings setup page', () => {
  it('opens the food section for an approved venue without the dish list', async () => {
    mount(<FoodSettingsPage />, 'APPROVED', {}, [], { offers_food: true, gstin: '22AAAAA0000A1Z5', food_tables: ['T1'] });
    const page = await screen.findByTestId('venue-food-settings');
    expect(await within(page).findByDisplayValue('22AAAAA0000A1Z5')).toBeTruthy();
    expect(screen.queryByTestId('register-venue-food-gstin-documents')).toBeNull();
  });

  it('points a venue still registering at Documents for its GST number', async () => {
    mount(<FoodSettingsPage />, 'DRAFT', {}, [], { offers_food: true, venue_name: null, owner_name: null });
    expect(await screen.findByTestId('register-venue-food-gstin-documents')).toBeTruthy();
  });
});
