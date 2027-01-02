import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { VenueSmartTable } from '../../src/tables';
import { FLOOR_FLAGS, m, makeHost, mountFloor, q, sentAs, serverError, STAY_PENDING, VENUE, type SentOperation } from '../common/floor';

const printQr = vi.hoisted(() => vi.fn());
vi.mock('../../src/tables/printQr', () => ({ printQr }));

const detail = (over: Record<string, unknown> = {}) => ({
  id: 't-1',
  venue_id: VENUE,
  label: 'T1',
  area: 'Window',
  floor: '',
  seats: 4,
  sort: 3,
  automations: { send_paid_to_kitchen: true, notify_staff: false, request_cleaning: true },
  open_order: null,
  status: 'AVAILABLE',
  status_changed_at: '2026-12-17T09:00:00.000Z',
  status_source: 'STAFF',
  qr_token: 'ABC123',
  history: [
    { kind: 'STATUS_CHANGED', at: '2026-12-17T08:00:00.000Z', to_status: 'IN_USE', actor_label: 'Ravi' },
    { kind: 'QR_OPENED', at: '2026-12-17T07:00:00.000Z', to_status: null, actor_label: 'Guest' },
  ],
  ...over,
});

const QR = q({ venueTableQrCode: { url: 'https://duncit.test/t/ABC123', qr_data_url: 'data:image/png;base64,AAAA' } });

const reads = (over: Record<string, unknown> = {}) => ({ VenueSmartTable: q({ venueTable: detail(over) }), VenueSmartTableQrCode: QR });

const mount = (options: Parameters<typeof mountFloor>[1] = {}) => {
  const host = makeHost();
  mountFloor(<VenueSmartTable tableId="t-1" {...host} />, options);
  return host;
};

describe('One table: reading it', () => {
  it('shows the calm notice while Tables is off, and waits while the flags load', async () => {
    mount({ flags: [] });
    expect(await screen.findByTestId('venue-smart-table-off')).toBeInTheDocument();
  });

  it('waits on a spinner while the flag list is still coming', () => {
    mount({ answers: { PublicFeatureFlags: STAY_PENDING } });
    expect(screen.getByTestId('venue-smart-table-loading')).toBeInTheDocument();
  });

  it('shows the table: name, seats and the parts it has, its status, code and history', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: reads() });
    const summary = await screen.findByTestId('table-summary');
    expect(summary).toHaveTextContent('T1');
    // The empty floor is left out of the line.
    expect(summary).toHaveTextContent('4 seats · Window');
    expect(summary).not.toHaveTextContent('Window ·');
    expect(screen.getByRole('radio', { name: 'Free' })).toBeChecked();
    expect(screen.getByTestId('table-qr')).toHaveTextContent('ABC123');
    expect(await screen.findByTestId('table-qr-picture')).toHaveAttribute('alt', 'QR code for T1');
    expect(screen.getByTestId('table-history-0')).toHaveTextContent('Set to Occupied');
    expect(screen.getByTestId('table-history-0')).toHaveTextContent('Ravi');
    expect(screen.getByTestId('table-history-1')).toHaveTextContent('Menu opened from the QR');
    // One dot for each step, and the status beside the name.
    expect(screen.getByTestId('table-history-dot-0')).toBeInTheDocument();
    expect(screen.getByTestId('table-history-dot-1')).toBeInTheDocument();
    expect(screen.getByTestId('table-summary-status')).toHaveTextContent('Free');
    expect(sentAs(sent, 'VenueSmartTable')).toEqual([{ id: 't-1' }]);
  });

  it('says how long it has been so, and that a camera said it while monitoring is on', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-17T09:08:00.000Z'));
    mount({ answers: reads({ status: 'IN_USE', status_source: 'CAMERA' }) });
    expect(await screen.findByTestId('table-timing')).toHaveTextContent('8 min · Camera says occupied');
    clock.mockRestore();
  });

  it('leaves the camera out of the timing line while monitoring is off', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-17T09:08:00.000Z'));
    mount({ flags: FLOOR_FLAGS.filter((flag) => flag !== VENUE_SMART_FLAGS.TABLE_MONITORING), answers: reads({ status: 'IN_USE', status_source: 'CAMERA' }) });
    expect(await screen.findByTestId('table-timing')).toHaveTextContent('8 min');
    expect(screen.getByTestId('table-timing')).not.toHaveTextContent('Camera');
    clock.mockRestore();
  });

  it('says when nothing has happened at the table yet', async () => {
    mount({ answers: reads({ history: [] }) });
    expect(await screen.findByTestId('table-history-empty')).toHaveTextContent('Nothing has happened at this table yet.');
  });

  it('leaves the QR out and never asks for it while Table QR is off', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, flags: FLOOR_FLAGS.filter((flag) => flag !== VENUE_SMART_FLAGS.TABLE_QR), answers: reads() });
    await screen.findByTestId('table-summary');
    expect(screen.queryByTestId('table-qr')).toBeNull();
    expect(screen.queryByTestId('table-automations')).toBeNull();
    expect(sentAs(sent, 'VenueSmartTableQrCode')).toHaveLength(0);
  });

  it('shows a failed read with Try again, and the switched-off notice for FEATURE_DISABLED', async () => {
    let answer: unknown = serverError('INTERNAL', 'Table is down');
    mount({ answers: { VenueSmartTable: () => answer as Record<string, unknown>, VenueSmartTableQrCode: QR } });
    const alert = await screen.findByTestId('table-error');
    expect(alert).toHaveTextContent('Table is down');
    answer = serverError('FEATURE_DISABLED', 'off');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('table-off')).toBeInTheDocument();
  });
});

describe('One table: status', () => {
  it('sets a new status at once, then reads the table again', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { ...reads(), SetVenueSmartTableStatus: m({ setVenueTableStatus: { id: 't-1', status: 'CLEANING', status_source: 'STAFF' } }) } });
    fireEvent.click(await screen.findByRole('radio', { name: 'Needs cleaning' }));
    await waitFor(() => expect(sentAs(sent, 'SetVenueSmartTableStatus')).toEqual([{ id: 't-1', status: 'CLEANING' }]));
    await waitFor(() => expect(sentAs(sent, 'VenueSmartTable')).toHaveLength(2));
  });

  it('says so when the status did not change, and reads nothing again', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { ...reads(), SetVenueSmartTableStatus: serverError('FORBIDDEN', 'Not your venue') } });
    fireEvent.click(await screen.findByRole('radio', { name: 'Reserved' }));
    expect(await screen.findByTestId('table-status-failed')).toHaveTextContent('Not your venue');
    expect(sentAs(sent, 'VenueSmartTable')).toHaveLength(1);
  });
});

describe('One table: its open order', () => {
  const FLAGS = [...FLOOR_FLAGS, VENUE_SMART_FLAGS.POS];
  const open_order = { id: 'o-7', order_no: 'B-1042', status: 'OPEN', total_paise: 125_050 };
  const FoodMenuCurrency = q({ publicFinanceSettings: { currency_symbol: '₹' } });

  it('shows the open bill with its status and total, and View order opens it on the counter', async () => {
    const host = mount({ flags: FLAGS, answers: { ...reads({ open_order }), FoodMenuCurrency } });
    expect(await screen.findByTestId('table-order-no')).toHaveTextContent('B-1042');
    await waitFor(() => expect(screen.getByTestId('table-order-line')).toHaveTextContent('Open · ₹1,250.50'));
    fireEvent.click(screen.getByRole('button', { name: 'View order B-1042' }));
    expect(host.onNavigate).toHaveBeenCalledWith({ to: 'bill', id: 'o-7', venueId: VENUE });
  });

  it('still shows the total while Finance has no currency to give', async () => {
    mount({ flags: FLAGS, answers: { ...reads({ open_order }), FoodMenuCurrency: q({ publicFinanceSettings: null }) } });
    expect(await screen.findByTestId('table-order-line')).toHaveTextContent('Open · 1,250.50');
  });

  it('says when no bill is open at the table', async () => {
    mount({ flags: FLAGS, answers: { ...reads(), FoodMenuCurrency } });
    expect(await screen.findByTestId('table-order-none')).toHaveTextContent('No open order');
    expect(screen.queryByTestId('table-order-view')).toBeNull();
  });

  it('leaves the order out while POS is off', async () => {
    mount({ answers: reads({ open_order }) });
    await screen.findByTestId('table-summary');
    expect(screen.queryByTestId('table-order')).toBeNull();
  });
});

describe('One table: what it does on its own', () => {
  const box = (name: RegExp) => screen.getByRole('switch', { name });

  it('shows each switch as it is, and saves only the one changed with the table as it was', async () => {
    const sent: SentOperation[] = [];
    let automations = detail().automations;
    mount({
      sent,
      answers: {
        ...reads(),
        VenueSmartTable: () => q({ venueTable: detail({ automations }) }),
        SaveVenueSmartTable: () => {
          automations = { ...automations, notify_staff: true };
          return m({ saveVenueTable: { id: 't-1' } });
        },
      },
    });
    await screen.findByTestId('table-automations');
    expect(box(/Send paid orders to the kitchen/)).toBeChecked();
    expect(box(/call staff/i)).not.toBeChecked();
    expect(box(/cleaning/i)).toBeChecked();
    fireEvent.click(box(/call staff/i));
    expect(box(/cleaning/i)).toBeDisabled();
    await waitFor(() => expect(box(/call staff/i)).toBeChecked());
    await waitFor(() => expect(box(/call staff/i)).toBeEnabled());
    expect(sentAs(sent, 'SaveVenueSmartTable')).toEqual([
      { input: { id: 't-1', venue_id: VENUE, label: 'T1', seats: 4, area: 'Window', floor: '', sort: 3, automations: { notify_staff: true } } },
    ]);
  });

  it('says so when a switch was not saved, and leaves it as it was', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { ...reads(), SaveVenueSmartTable: serverError('FORBIDDEN', 'Not your venue') } });
    await screen.findByTestId('table-automations');
    fireEvent.click(box(/cleaning/i));
    expect(await screen.findByTestId('table-automations-error')).toHaveTextContent('Not your venue');
    expect(box(/cleaning/i)).toBeChecked();
    expect(sentAs(sent, 'VenueSmartTable')).toHaveLength(1);
  });

  it('logs a failed read after a save, and does not call it a failed save', async () => {
    let saved = false;
    const host = mount({
      answers: {
        ...reads(),
        VenueSmartTable: () => (saved ? serverError('INTERNAL', 'Table is down') : q({ venueTable: detail() })),
        SaveVenueSmartTable: () => {
          saved = true;
          return m({ saveVenueTable: { id: 't-1' } });
        },
      },
    });
    await screen.findByTestId('table-automations');
    fireEvent.click(box(/cleaning/i));
    await waitFor(() => expect(host.logger.error).toHaveBeenCalledWith('venue-smart', 'reloadTable', expect.objectContaining({ error: expect.any(Error) })));
    expect(screen.queryByTestId('table-automations-error')).toBeNull();
  });
});

describe('One table: its QR', () => {
  it('downloads the picture under the table name and prints it on its own page', async () => {
    mount({ answers: reads() });
    const download = await screen.findByTestId('table-qr-download');
    expect(download).toHaveAttribute('href', 'data:image/png;base64,AAAA');
    expect(download).toHaveAttribute('download', 'T1-qr.png');
    fireEvent.click(screen.getByTestId('table-qr-print'));
    expect(printQr).toHaveBeenCalledWith('data:image/png;base64,AAAA', 'QR code for T1');
  });

  it('says the picture did not load, and offers no download or print without it', async () => {
    mount({ answers: { ...reads(), VenueSmartTableQrCode: serverError('INTERNAL', 'no picture') } });
    expect(await screen.findByTestId('table-qr-failed')).toHaveTextContent('The QR picture did not load.');
    expect(screen.queryByTestId('table-qr-download')).toBeNull();
    expect(screen.queryByTestId('table-qr-print')).toBeNull();
  });

  it('makes a new QR only after the owner confirms, then reads the picture and the table again', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { ...reads(), RotateVenueSmartTableQr: m({ rotateVenueTableQr: { id: 't-1', qr_token: 'NEW999' } }) } });
    fireEvent.click(await screen.findByTestId('table-qr-rotate'));
    const ask = await screen.findByRole('dialog', { name: 'Make a new QR?' });
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Make a new QR?' })).toBeNull());
    expect(sentAs(sent, 'RotateVenueSmartTableQr')).toHaveLength(0);

    fireEvent.click(screen.getByTestId('table-qr-rotate'));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Make a new QR?' })).getByRole('button', { name: 'Make new QR' }));
    await waitFor(() => expect(sentAs(sent, 'RotateVenueSmartTableQr')).toEqual([{ id: 't-1' }]));
    await waitFor(() => expect(sentAs(sent, 'VenueSmartTableQrCode').length).toBeGreaterThanOrEqual(2));
    await waitFor(() => expect(sentAs(sent, 'VenueSmartTable')).toHaveLength(2));
  });

  it('says so when no new QR was made', async () => {
    mount({ answers: { ...reads(), RotateVenueSmartTableQr: serverError('INTERNAL', 'Could not rotate') } });
    fireEvent.click(await screen.findByTestId('table-qr-rotate'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Make new QR' }));
    expect(await screen.findByTestId('table-qr-rotate-failed')).toHaveTextContent('Could not rotate');
  });
});

describe('One table: edit and delete', () => {
  it('edits the table with its id kept, then reads it again', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { ...reads(), SaveVenueSmartTable: m({ saveVenueTable: { id: 't-1' } }) } });
    fireEvent.click(await screen.findByTestId('table-edit'));
    const dialog = screen.getByTestId('table-dialog');
    expect(within(dialog).getByText('Edit table')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/Table name/)).toHaveValue('T1');
    fireEvent.change(within(dialog).getByLabelText(/Seats/), { target: { value: '8' } });
    fireEvent.click(within(dialog).getByTestId('table-form-submit'));
    await waitFor(() => expect(screen.queryByTestId('table-dialog')).toBeNull());
    expect(sentAs(sent, 'SaveVenueSmartTable')).toEqual([{ input: { id: 't-1', venue_id: VENUE, label: 'T1', seats: 8, area: 'Window', floor: '' } }]);
    await waitFor(() => expect(sentAs(sent, 'VenueSmartTable')).toHaveLength(2));
  });

  it('closes the edit dialog on Cancel without saving', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: reads() });
    fireEvent.click(await screen.findByTestId('table-edit'));
    fireEvent.click(screen.getByTestId('table-form-cancel'));
    await waitFor(() => expect(screen.queryByTestId('table-dialog')).toBeNull());
    expect(sentAs(sent, 'SaveVenueSmartTable')).toHaveLength(0);
  });

  it('deletes only after the owner confirms, then goes back to the tables', async () => {
    const sent: SentOperation[] = [];
    const host = mount({ sent, answers: { ...reads(), DeleteVenueSmartTable: m({ deleteVenueTable: true }) } });
    fireEvent.click(await screen.findByRole('button', { name: 'Delete table T1' }));
    const ask = await screen.findByRole('dialog', { name: 'Delete T1?' });
    expect(ask).toHaveTextContent('Its history stays');
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Delete T1?' })).toBeNull());
    expect(sentAs(sent, 'DeleteVenueSmartTable')).toHaveLength(0);
    expect(host.onNavigate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('table-delete'));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Delete T1?' })).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(host.onNavigate).toHaveBeenCalledWith({ to: 'tables' }));
    expect(sentAs(sent, 'DeleteVenueSmartTable')).toEqual([{ id: 't-1' }]);
  });

  it('stays on the table with the reason when the delete is refused', async () => {
    const host = mount({ answers: { ...reads(), DeleteVenueSmartTable: serverError('BAD_USER_INPUT', 'It has an open bill') } });
    fireEvent.click(await screen.findByTestId('table-delete'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByTestId('table-delete-failed')).toHaveTextContent('It has an open bill');
    expect(host.onNavigate).not.toHaveBeenCalled();
    expect(host.logger.error).toHaveBeenCalledWith('venue-smart', 'deleteTable', expect.anything());
  });
});
