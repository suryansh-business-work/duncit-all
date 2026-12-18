/** What the owner sees before opening a till: the devices that are paired, and the printer and card machine of this till. */
import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import type { SentOperation } from './scriptedLink';
import { ALL_POS_FLAGS, counterReads, mountSmart, posTool, q, register, sentAs } from './posFixtures';

const device = (role: string, online: boolean, id = role) => ({ id, name: id, role, online, last_seen_at: null });
const closedTill = (settings: Record<string, unknown> = {}) => {
  const till = register() as { settings: Record<string, unknown> };
  return register({ open_shift_id: null, settings: { ...till.settings, ...settings } });
};
const show = (settings: Record<string, unknown>, devices: Record<string, unknown>, flags = [...ALL_POS_FLAGS, VENUE_SMART_FLAGS.DEVICES]) => {
  const sent: SentOperation[] = [];
  mountSmart(posTool(), {
    flags,
    sent,
    answers: { ...counterReads([closedTill(settings)]), VenueSmartDevices: q({ venueDevices: { management: [], local_ai: [], ...devices } }) },
  });
  return sent;
};

describe('Before the till opens', () => {
  it('lists the paired screens and this till’s machines, pointing at what is off without stopping the till', async () => {
    show(
      { receipt_printer: { type: 'NETWORK', width: 80, name: 'Epson' }, card_terminal: { label: 'Pine', paired: false } },
      { management: [device('REGISTER', true), device('MANAGER', true)], local_ai: [device('KITCHEN', false)] },
    );
    const checks = await screen.findByTestId('pos-open-checks');
    const kitchen = await within(checks).findByTestId('pos-open-check-kitchen');
    expect(within(kitchen).getByText('Offline')).toBeTruthy();
    expect(within(within(checks).getByTestId('pos-open-check-counter')).getByText('Online')).toBeTruthy();
    expect(within(within(checks).getByTestId('pos-open-check-printer')).getByText('Epson · Set up')).toBeTruthy();
    expect(within(within(checks).getByTestId('pos-open-check-card')).getByText('Pine · Not connected')).toBeTruthy();
    expect(within(checks).getAllByRole('listitem')).toHaveLength(4);
    expect(within(checks).getByTestId('pos-open-checks-note').textContent).toBe('You can still open the till.');
    expect((screen.getByTestId('open-shift-submit') as HTMLButtonElement).disabled).toBe(false);
  });

  it('has no note when all is well', async () => {
    show({}, { management: [device('KITCHEN', true)] });
    const checks = await screen.findByTestId('pos-open-checks');
    expect(within(checks).getAllByRole('listitem')).toHaveLength(1);
    expect(within(checks).queryByTestId('pos-open-checks-note')).toBeNull();
  });

  it('shows nothing when the venue uses none of them, and asks for no devices while Devices is off', async () => {
    const sent = show({}, {}, ALL_POS_FLAGS);
    expect(await screen.findByTestId('open-shift-form')).toBeTruthy();
    expect(screen.queryByTestId('pos-open-checks')).toBeNull();
    expect(sentAs(sent, 'VenueSmartDevices')).toHaveLength(0);
  });
});
