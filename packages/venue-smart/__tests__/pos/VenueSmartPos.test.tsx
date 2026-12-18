import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { STAY_PENDING, type SentOperation } from './scriptedLink';
import { counterReads, m, menu, mountSmart, posTool, q, register, sentAs, serverError, shift } from './posFixtures';

describe('Counter POS tool', () => {
  it('shows the calm switched-off notice while the POS flag is off', async () => {
    const sent: SentOperation[] = [];
    mountSmart(posTool(), { flags: [], sent });
    expect(await screen.findByTestId('venue-smart-pos-off')).toBeTruthy();
    expect(screen.queryByTestId('pos-menu')).toBeNull();
    expect(sentAs(sent, 'WebPosRegisters')).toHaveLength(0);
  });

  it('waits on a spinner while the flag list is still coming', () => {
    mountSmart(posTool(), { answers: { PublicFeatureFlags: STAY_PENDING } });
    expect(screen.getByTestId('venue-smart-pos-loading')).toBeTruthy();
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('shows the switched-off notice when the server says the feature is off', async () => {
    mountSmart(posTool(), { answers: { ...counterReads(), WebPosRegisters: serverError('FEATURE_DISABLED') } });
    expect(await screen.findByTestId('pos-off')).toBeTruthy();
  });

  it('shows a failed read with Try again, which reads the registers and the menu again', async () => {
    const sent: SentOperation[] = [];
    let fail = true;
    mountSmart(posTool(), {
      sent,
      answers: { ...counterReads(), WebPosMenu: () => (fail ? serverError('INTERNAL', 'Menu is down') : q({ venuePosMenu: menu() })) },
    });
    const alert = await screen.findByTestId('pos-error');
    expect(alert.textContent).toContain('Menu is down');
    fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('pos-menu')).toBeTruthy();
    expect(sentAs(sent, 'WebPosRegisters').length).toBeGreaterThanOrEqual(2);
  });

  it('sends the owner to POS settings when the venue has no register in use', async () => {
    const onOpenSettings = vi.fn();
    mountSmart(posTool({ onOpenSettings }), { answers: counterReads([register({ active: false })]) });
    const notice = await screen.findByTestId('pos-no-register');
    expect(notice.textContent).toContain('Add a register in POS settings');
    fireEvent.click(within(notice).getByRole('button', { name: 'Open POS settings' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('opens a closed till with the counted cash in paise and one operation id, then reads the registers again', async () => {
    const sent: SentOperation[] = [];
    let open = false;
    mountSmart(posTool(), {
      sent,
      answers: {
        ...counterReads(),
        WebPosRegisters: () => q({ venueRegisters: [register({ open_shift_id: open ? 'shift-1' : null })] }),
        WebPosOpenShift: () => {
          open = true;
          return m({ openVenueShift: shift() });
        },
      },
    });
    expect((await screen.findByTestId('pos-till-status')).textContent).toBe('Till closed');
    fireEvent.change(screen.getByLabelText('Cash in the drawer (₹)'), { target: { value: '500.50' } });
    fireEvent.click(screen.getByTestId('open-shift-submit'));
    expect(await screen.findByText('Till opened')).toBeTruthy();
    const [input] = sentAs(sent, 'WebPosOpenShift').map((vars) => vars.input as Record<string, unknown>);
    expect(input).toMatchObject({ register_id: 'reg-1', opening_cash_paise: 50050 });
    expect(typeof input.client_op_id).toBe('string');
    expect((await screen.findByTestId('pos-menu')).textContent).toContain('Masala chai');
    expect(screen.getByTestId('pos-till-status').textContent).toBe('Till open · Front counter');
  });

  it('opens with what the last shift counted when the drawer box is left empty', async () => {
    const sent: SentOperation[] = [];
    mountSmart(posTool(), {
      sent,
      answers: { ...counterReads([register({ open_shift_id: null })]), WebPosOpenShift: m({ openVenueShift: shift() }) },
    });
    fireEvent.click(await screen.findByTestId('open-shift-submit'));
    await waitFor(() => expect(sentAs(sent, 'WebPosOpenShift')).toHaveLength(1));
    expect((sentAs(sent, 'WebPosOpenShift')[0].input as Record<string, unknown>).opening_cash_paise).toBeUndefined();
  });

  it('keeps the till closed and says why when the server refuses to open it', async () => {
    mountSmart(posTool(), {
      answers: { ...counterReads([register({ open_shift_id: null })]), WebPosOpenShift: serverError('POS_SHIFT_ALREADY_OPEN') },
    });
    fireEvent.change(await screen.findByLabelText('Cash in the drawer (₹)'), { target: { value: 'lots' } });
    fireEvent.click(screen.getByTestId('open-shift-submit'));
    expect(await screen.findByText('Enter an amount like 250 or 250.50')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Cash in the drawer (₹)'), { target: { value: '0' } });
    fireEvent.click(screen.getByTestId('open-shift-submit'));
    expect(await screen.findByText(/already open/i)).toBeTruthy();
    expect(screen.getByTestId('pos-open-shift')).toBeTruthy();
  });

  it('lets the owner pick between registers in use', async () => {
    mountSmart(posTool(), {
      answers: counterReads([register(), register({ id: 'reg-2', name: 'Bar till', open_shift_id: null }), register({ id: 'reg-3', name: 'Old till', active: false })]),
    });
    await screen.findByTestId('pos-menu');
    const select = screen.getByLabelText('Register');
    fireEvent.mouseDown(select);
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).queryByText('Old till')).toBeNull();
    fireEvent.click(within(listbox).getByText('Bar till'));
    expect(await screen.findByTestId('pos-open-shift')).toBeTruthy();
    expect(screen.getByTestId('pos-till-status').textContent).toBe('Till closed');
  });
});
