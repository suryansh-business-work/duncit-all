import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { m, sentAs, serverError, STAY_PENDING, VENUE, type ScriptedResult, type SentOperation } from '../common/floor';
import { device, devicesAnswer, mountDevices as mount } from './deviceFixtures';

const pairing = (over: Record<string, unknown> = {}) =>
  m({ createVenuePairingCode: { code: '123456', expires_at: new Date(Date.now() + 300_000).toISOString(), qr_data_url: 'data:image/png;base64,QR', ...over } });

afterEach(() => {
  vi.useRealTimers();
});

describe('Devices tool: the list', () => {
  it('shows the calm notice while Devices is off, and a spinner while the flags load', async () => {
    mount({ flags: [] });
    expect(await screen.findByTestId('venue-smart-devices-off')).toBeInTheDocument();
  });

  it('waits on a spinner while the flag list is still coming', () => {
    mount({ answers: { PublicFeatureFlags: STAY_PENDING } });
    expect(screen.getByTestId('venue-smart-devices-loading')).toBeInTheDocument();
  });

  it('lists the devices in their two groups, each saying whether it is online', async () => {
    const camera = device({ id: 'd-2', name: 'Door phone', role: 'CAMERA', online: false, last_seen_at: null });
    const kitchen = device({ id: 'd-3', name: 'Kitchen tab', role: 'KITCHEN', online: false });
    mount({ answers: { VenueSmartDevices: devicesAnswer([device(), kitchen], [camera]) } });
    const counter = await screen.findByTestId('devices-management');
    expect(counter).toHaveTextContent('Counter and kitchen');
    expect(within(counter).getByTestId('device-d-1')).toHaveAccessibleName('Counter tablet, Counter, Online');
    expect(within(counter).getByTestId('device-d-3')).toHaveTextContent(/Seen /);
    const ai = screen.getByTestId('devices-local-ai');
    expect(ai).toHaveTextContent('Cameras and AI');
    expect(within(ai).getByTestId('device-d-2')).toHaveTextContent('Not seen yet');
  });

  it('leaves out a group with no devices', async () => {
    mount({ answers: { VenueSmartDevices: devicesAnswer([device()], []) } });
    await screen.findByTestId('devices-management');
    expect(screen.queryByTestId('devices-local-ai')).toBeNull();
  });

  it('says there are no devices yet', async () => {
    mount({ answers: { VenueSmartDevices: devicesAnswer([], []) } });
    expect(await screen.findByTestId('devices-empty')).toHaveTextContent('No phones or tablets yet');
  });

  it('shows a failed read with Try again, and the switched-off notice for FEATURE_DISABLED', async () => {
    let answer: ScriptedResult = serverError('INTERNAL', 'Devices are down');
    mount({ answers: { VenueSmartDevices: () => answer } });
    const alert = await screen.findByTestId('devices-error');
    expect(alert).toHaveTextContent('Devices are down');
    answer = serverError('FEATURE_DISABLED', 'off');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('devices-off')).toBeInTheDocument();
  });
});

describe('Devices tool: pairing a new device', () => {
  it('asks for a code for the picked job and name, shows it big with its QR, and New code asks again', async () => {
    const sent: SentOperation[] = [];
    let n = 0;
    mount({
      sent,
      answers: {
        VenueSmartDevices: devicesAnswer([], []),
        CreateVenueSmartPairingCode: () => {
          n += 1;
          return pairing({ code: n === 1 ? '123456' : '654321' });
        },
      },
    });
    fireEvent.click(await screen.findByTestId('devices-add'));
    const dialog = screen.getByTestId('add-device');
    // An untouched name follows the job.
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue('Counter');
    fireEvent.click(within(dialog).getByRole('radio', { name: /Kitchen/ }));
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue('Kitchen');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Get a code' }));
    const digits = await screen.findByTestId('pairing-code-digits');
    expect(digits).toHaveTextContent('123 456');
    expect(digits).toHaveAttribute('aria-label', '1 2 3 4 5 6');
    expect(screen.getByTestId('pairing-code-countdown')).toHaveTextContent(/Works for [45]:\d\d/);
    expect(screen.getByTestId('pairing-code-qr')).toHaveAttribute('src', 'data:image/png;base64,QR');
    expect(sentAs(sent, 'CreateVenueSmartPairingCode')).toEqual([{ input: { venue_id: VENUE, role: 'KITCHEN', device_name: 'Kitchen' } }]);
    // Nothing about a device session is ever asked for.
    expect(JSON.stringify(sent)).not.toMatch(/deviceSession|session_token/);

    fireEvent.click(screen.getByRole('button', { name: 'New code' }));
    expect(await screen.findByText('654 321')).toBeInTheDocument();
    expect(sentAs(sent, 'CreateVenueSmartPairingCode')[1]).toEqual(sentAs(sent, 'CreateVenueSmartPairingCode')[0]);
  });

  it('keeps a typed name when the job changes', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { VenueSmartDevices: devicesAnswer(), CreateVenueSmartPairingCode: pairing() } });
    fireEvent.click(await screen.findByTestId('devices-add'));
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: '  Front door  ' } });
    fireEvent.click(screen.getByRole('radio', { name: /Camera/ }));
    expect(screen.getByLabelText(/^Name/)).toHaveValue('  Front door  ');
    fireEvent.click(screen.getByRole('button', { name: 'Get a code' }));
    await screen.findByTestId('pairing-code');
    expect(sentAs(sent, 'CreateVenueSmartPairingCode')).toEqual([{ input: { venue_id: VENUE, role: 'CAMERA', device_name: 'Front door' } }]);
  });

  it('refuses an empty name and asks for no code', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { VenueSmartDevices: devicesAnswer() } });
    fireEvent.click(await screen.findByTestId('devices-add'));
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Get a code' }));
    expect(await screen.findByText('Give the device a name')).toBeInTheDocument();
    expect(sentAs(sent, 'CreateVenueSmartPairingCode')).toHaveLength(0);
  });

  it('says why no code came, and stays on the form', async () => {
    mount({ answers: { VenueSmartDevices: devicesAnswer(), CreateVenueSmartPairingCode: serverError('LIMIT', 'Too many devices') } });
    fireEvent.click(await screen.findByTestId('devices-add'));
    fireEvent.click(screen.getByRole('button', { name: 'Get a code' }));
    expect(await screen.findByTestId('add-device-error')).toHaveTextContent('Too many devices');
    expect(screen.getByTestId('add-device-form')).toBeInTheDocument();
  });

  it('counts the code down, says when it has run out, and its QR can no longer be scanned', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mount({ answers: { VenueSmartDevices: devicesAnswer(), CreateVenueSmartPairingCode: pairing({ expires_at: new Date(Date.now() + 2_000).toISOString() }) } });
    fireEvent.click(await screen.findByTestId('devices-add'));
    fireEvent.click(screen.getByRole('button', { name: 'Get a code' }));
    expect(await screen.findByTestId('pairing-code-countdown')).toHaveTextContent(/Works for 0:0[12]/);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000);
    });
    expect(screen.getByTestId('pairing-code-countdown')).toHaveTextContent('This code has run out. Get a new one.');
    expect(screen.getByTestId('pairing-code-qr')).toHaveStyle({ opacity: '0.2' });
    // Nothing here moves on by itself, so it does not say it is waiting.
    expect(screen.queryByTestId('pairing-code-waiting')).toBeNull();
  });

  it('reads the list again when the dialog closes, a device may have joined', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { VenueSmartDevices: devicesAnswer() } });
    fireEvent.click(await screen.findByTestId('devices-add'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('add-device')).toBeNull());
    await waitFor(() => expect(sentAs(sent, 'VenueSmartDevices')).toHaveLength(2));
  });
});
