import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { VENUE_CAMERA_JOIN_CHECK_MS } from '@duncit/utils';
import { m, sentAs, serverError, VENUE, type SentOperation } from '../common/floor';
import { list, mountCameras, next, openAdd, row } from './camerasMount';

/** "Another phone" becomes a camera by one QR: no form, no second step on the camera list. */
let codes = 0;
const pairing = () => {
  codes += 1;
  return m({ createVenuePairingCode: { code: `12345${codes}`, expires_at: new Date(Date.now() + 300_000).toISOString(), qr_data_url: `data:image/png;base64,QR${codes}` } });
};

const toPairing = async (purpose: RegExp) => {
  const dialog = await openAdd();
  fireEvent.click(within(dialog).getByRole('radio', { name: /Another phone/ }));
  next();
  fireEvent.click(within(dialog).getByRole('radio', { name: purpose }));
  next();
  return dialog;
};

const check = () => act(() => vi.advanceTimersByTimeAsync(VENUE_CAMERA_JOIN_CHECK_MS));

beforeEach(() => {
  codes = 0;
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => vi.useRealTimers());

describe('Another phone as a camera', () => {
  it('shows its QR at once under the next free name, and opens the camera when the phone joins', async () => {
    const sent: SentOperation[] = [];
    let cameras = [row({ name: 'Door camera' })];
    const host = mountCameras({ sent, answers: { VenueSmartCameras: () => list(cameras), CreateVenueSmartPairingCode: pairing } });
    await toPairing(/Door/);
    expect(await screen.findByTestId('pairing-code-qr')).toHaveAttribute('src', 'data:image/png;base64,QR1');
    expect(screen.getByTestId('pairing-code-waiting')).toHaveTextContent('Waiting for the other phone to join');
    expect(sentAs(sent, 'CreateVenueSmartPairingCode')).toEqual([
      { input: { venue_id: VENUE, role: 'CAMERA', device_name: 'Door camera 2', camera: { name: 'Door camera 2', purpose: 'ENTRY' } } },
    ]);
    await check();
    expect(host.onNavigate).not.toHaveBeenCalled();
    cameras = [...cameras, row({ id: 'cam-new', name: 'Door camera 2', kind: 'PHONE' })];
    await check();
    expect(host.onNavigate).toHaveBeenCalledWith({ to: 'camera', id: 'cam-new' });
    await check();
    expect(host.onNavigate).toHaveBeenCalledTimes(1);
  });

  it('gives a new code when asked, still looking for the same first phone', async () => {
    const sent: SentOperation[] = [];
    mountCameras({ sent, answers: { VenueSmartCameras: list([]), CreateVenueSmartPairingCode: pairing } });
    await toPairing(/Tables/);
    await screen.findByTestId('pairing-code-qr');
    fireEvent.click(screen.getByTestId('pair-camera-new'));
    await vi.waitFor(() => expect(screen.getByTestId('pairing-code-qr')).toHaveAttribute('src', 'data:image/png;base64,QR2'));
    expect(sentAs(sent, 'CreateVenueSmartPairingCode')[1]).toMatchObject({ input: { camera: { name: 'Tables camera', purpose: 'TABLES' } } });
  });

  it('opens the camera once, however many checks a slow server left waiting', async () => {
    let cameras: ReturnType<typeof row>[] | null = [];
    const held: ((answer: ReturnType<typeof list>) => void)[] = [];
    const host = mountCameras({
      answers: {
        VenueSmartCameras: () => (cameras ? list(cameras) : new Promise((resolve) => held.push(resolve))),
        CreateVenueSmartPairingCode: pairing,
      },
    });
    await toPairing(/Door/);
    await screen.findByTestId('pairing-code-qr');
    // The server is slow from here on: two checks are on their way at once.
    cameras = null;
    await check();
    await check();
    expect(held.length).toBeGreaterThan(0);
    cameras = [row({ id: 'cam-new', name: 'Door camera', kind: 'PHONE' })];
    const joined = list(cameras);
    await act(async () => held.forEach((answer) => answer(joined)));
    await vi.waitFor(() => expect(host.onNavigate).toHaveBeenCalledWith({ to: 'camera', id: 'cam-new' }));
    await check();
    expect(host.onNavigate).toHaveBeenCalledTimes(1);
  });

  it('says so when the server answered without a code', async () => {
    mountCameras({ answers: { VenueSmartCameras: list([]), CreateVenueSmartPairingCode: () => null as unknown as Record<string, unknown> } });
    await toPairing(/Door/);
    expect(await screen.findByTestId('pair-camera-error')).toHaveTextContent('That did not save');
  });

  it('waits on a spinner, and says why no code came', async () => {
    mountCameras({ answers: { VenueSmartCameras: list([]), CreateVenueSmartPairingCode: serverError('LIMIT', 'Too many devices') } });
    await toPairing(/Door/);
    expect(screen.getByTestId('pair-camera-loading')).toBeInTheDocument();
    expect(await screen.findByTestId('pair-camera-error')).toHaveTextContent('Too many devices');
    expect(screen.queryByTestId('pairing-code')).toBeNull();
  });

  it('never takes an unread camera list for an empty one', async () => {
    let answer: Record<string, unknown> | null = list([]);
    const sent: SentOperation[] = [];
    mountCameras({ sent, answers: { VenueSmartCameras: () => answer as Record<string, unknown>, CreateVenueSmartPairingCode: pairing } });
    await screen.findByTestId('cameras-empty');
    answer = null;
    await toPairing(/Door/);
    expect(await screen.findByTestId('pair-camera-error')).toHaveTextContent('We could not load this');
    expect(sentAs(sent, 'CreateVenueSmartPairingCode')).toHaveLength(0);
  });
});
