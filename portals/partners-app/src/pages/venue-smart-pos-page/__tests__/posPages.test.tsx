import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { STUDIO_OPTION_LIST, VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import { renderWithProviders } from '../../../__tests__/render';
import { scriptedLink, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../../../__tests__/groupC-link';
import VenueSmartKitchenPage from '../../venue-smart-kitchen-page/VenueSmartKitchenPage';
import VenueSmartPosSettingsPage from '../../venue-smart-pos-settings-page/VenueSmartPosSettingsPage';
import { POS_SETTINGS_PATH } from '../posPaths';
import VenueSmartPosPage from '../VenueSmartPosPage';

const venue = (over: Record<string, unknown> = {}) => ({ __typename: 'Venue', id: 'venue-1', venue_name: 'Blue Kettle', city: 'Pune', status: 'APPROVED', offers_food: true, ...over });

const flags = (...on: VenueSmartFlagKey[]) => ({
  publicFeatureFlags: Object.values(VENUE_SMART_FLAGS).map((key) => ({ __typename: 'PublicFeatureFlag', key, enabled: on.includes(key) })),
});

const staff = { __typename: 'VenueStaffMember', id: 's-1', name: 'Ravi Kumar', role: 'MANAGER', active: true, pin_set: true, pin_locked_until: null };
const shift = {
  __typename: 'VenueShift',
  id: 'shift-1',
  register_id: 'reg-1',
  register_name: 'Front counter',
  cashier_name: 'Asha Rao',
  status: 'OPEN',
  opening_cash_paise: 0,
  opened_at: '2026-12-17T08:00:00.000Z',
  closed_at: null,
  totals: null,
  pending_upi: 0,
  expected_cash_paise: null,
  counted_cash_paise: null,
  difference_paise: null,
};

interface Mount {
  route: string;
  on?: VenueSmartFlagKey[];
  answers?: Record<string, ScriptedAnswer>;
  sent?: SentOperation[];
}

const mount = (ui: ReactElement, { route, on = [], answers = {}, sent = [] }: Mount) =>
  renderWithProviders(ui, { route, link: scriptedLink({ VenueFoodOrderVenues: { myVenues: [venue()] }, PublicFeatureFlags: flags(...on), ...answers }, sent) });

afterEach(() => {
  cleanup();
});

describe('Venue Smart counter pages on the Partners console', () => {
  it.each([
    ['Counter POS', <VenueSmartPosPage key="pos" />, '/venues/smart/pos', 'venue-smart-pos'],
    ['Kitchen board', <VenueSmartKitchenPage key="kitchen" />, '/venues/smart/kitchen', 'venue-smart-kitchen'],
    ['POS settings', <VenueSmartPosSettingsPage key="settings" />, '/venues/smart/pos-settings', 'venue-smart-pos-settings'],
  ])('%s: the header, the venue picker, then the tool for the picked venue', async (title, ui, route, testId) => {
    mount(ui, { route });
    expect(screen.getByTestId(`${testId}-page`)).toBeTruthy();
    expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    // Every flag is off here, so the tool, mounted for Blue Kettle, shows its calm notice.
    expect(await screen.findByTestId(`${testId}-off`)).toBeTruthy();
    expect(screen.getByTestId('venue-picker')).toHaveProperty('value', 'venue-1');
  });

  it('shows the way to switch food on for a venue that serves none, and mounts no counter', async () => {
    mount(<VenueSmartPosPage />, { route: '/venues/smart/pos', on: [VENUE_SMART_FLAGS.POS], answers: { VenueFoodOrderVenues: { myVenues: [venue({ offers_food: false })] } } });
    expect((await screen.findByTestId('venue-smart-pos-no-food')).textContent).toContain('Venue Smart’s counter needs food switched on for this venue.');
    expect(screen.queryByTestId('pos-no-register')).toBeNull();
  });

  it.each([
    ['puts the bill a table’s View order names on the desk', '/venues/smart/pos?venue=venue-1&bill=o-7', [{ id: 'o-7' }]],
    ['leaves a bill of another venue alone', '/venues/smart/pos?venue=venue-2&bill=o-7', []],
  ])('%s', async (_what, route, asked) => {
    const sent: SentOperation[] = [];
    const register = {
      __typename: 'VenueRegister',
      id: 'reg-1',
      name: 'Front counter',
      location: '',
      active: true,
      open_shift_id: 'shift-1',
      settings: {
        __typename: 'VenueRegisterSettings',
        manager_approval: false,
        print_receipt_after_payment: false,
        barcode_scanner: false,
        receipt_printer: { __typename: 'VenueReceiptPrinter', type: 'NONE', width: null, name: null },
        card_terminal: null,
      },
    };
    mount(<VenueSmartPosPage />, {
      route,
      on: [VENUE_SMART_FLAGS.POS],
      sent,
      answers: {
        WebPosRegisters: { venueRegisters: [register] },
        WebPosMenu: { venuePosMenu: { __typename: 'VenuePosMenu', venue_id: 'venue-1', currency_symbol: '₹', dishes: [] } },
        WebPosOrder: STAY_PENDING,
      },
    });
    // The desk is on the page once it lists the day's bills.
    await waitFor(() => expect(sent.some((op) => op.name === 'WebPosOrders')).toBe(true));
    expect(sent.filter((op) => op.name === 'WebPosOrder').map((op) => op.variables)).toEqual(asked);
  });

  it('sends an owner with no register to POS settings, the path the Studio catalogue lists', async () => {
    const settings = STUDIO_OPTION_LIST.VENUE.find((option) => option.key === 'smart-pos-settings');
    expect(settings?.portal).toBe(POS_SETTINGS_PATH);
    mount(<VenueSmartPosPage />, {
      route: '/venues/smart/pos',
      on: [VENUE_SMART_FLAGS.POS],
      answers: {
        WebPosRegisters: { venueRegisters: [] },
        WebPosMenu: { venuePosMenu: { __typename: 'VenuePosMenu', venue_id: 'venue-1', currency_symbol: '₹', dishes: [] } },
      },
    });
    fireEvent.click(await screen.findByTestId('pos-open-settings'));
    expect(screen.getByTestId('location').textContent).toBe(POS_SETTINGS_PATH);
  });

  it('keeps the settings tab in the URL: opens on the linked tab and writes each switch back', async () => {
    mount(<VenueSmartPosSettingsPage />, {
      route: '/venues/smart/pos-settings?selectedtab=shifts',
      on: [VENUE_SMART_FLAGS.POS],
      answers: {
        WebPosCurrency: { venuePosMenu: { __typename: 'VenuePosMenu', venue_id: 'venue-1', currency_symbol: '₹' } },
        WebPosShifts: { venueShifts: [shift] },
        WebPosStaff: { venueStaffMembers: [staff] },
      },
    });
    expect(await screen.findByText('Asha Rao')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Staff' }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/venues/smart/pos-settings?selectedtab=staff'));
    expect(await screen.findByText('Ravi Kumar')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Staff' }).getAttribute('aria-selected')).toBe('true');
  });
});
