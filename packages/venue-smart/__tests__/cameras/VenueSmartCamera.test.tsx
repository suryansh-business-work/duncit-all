import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { FLOOR_FLAGS, m, q, sentAs, serverError, STAY_PENDING, type ScriptedResult, type SentOperation } from '../common/floor';
import { camera, cameraAnswer, doorLine, mountCamera as mount, openMore } from './cameraFixtures';

describe('One camera: reading it', () => {
  it('shows the calm notice while no camera kind is on', async () => {
    mount({ flags: [VENUE_SMART_FLAGS.TABLES] });
    expect(await screen.findByTestId('venue-smart-camera-off')).toBeInTheDocument();
  });

  it('waits on a spinner while the flag list is still coming', () => {
    mount({ answers: { PublicFeatureFlags: STAY_PENDING } });
    expect(screen.getByTestId('venue-smart-camera-loading')).toBeInTheDocument();
  });

  it('shows a failed read with Try again, which reads the camera again', async () => {
    let answer: ScriptedResult = serverError('INTERNAL', 'Camera is down');
    mount({ answers: { VenueSmartCamera: () => answer } });
    const alert = await screen.findByTestId('camera-error');
    expect(alert).toHaveTextContent('Camera is down');
    answer = cameraAnswer();
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('camera-summary')).toBeInTheDocument();
  });

  it('shows the switched-off notice when the server answers FEATURE_DISABLED', async () => {
    mount({ answers: { VenueSmartCamera: serverError('FEATURE_DISABLED', 'off') } });
    expect(await screen.findByTestId('camera-off')).toBeInTheDocument();
  });

  it('shows what it is, how it is doing and since when, and that a phone counts it', async () => {
    mount({ answers: { VenueSmartCamera: cameraAnswer({ counting_line: doorLine }) } });
    const summary = await screen.findByTestId('camera-summary');
    expect(summary).toHaveTextContent('Door · IP camera');
    expect(within(summary).getByTestId('camera-status')).toHaveTextContent('Online');
    expect(summary).toHaveTextContent('Counting now.');
    expect(within(summary).getByTestId('camera-heartbeat')).toHaveTextContent(/^Last heard from /);
    expect(within(summary).getByTestId('camera-counter')).toHaveTextContent('A phone is counting this camera now.');
    // A door camera draws its counting line.
    expect(screen.getByTestId('camera-line')).toBeInTheDocument();
    expect(screen.queryByTestId('camera-zones')).toBeNull();
  });

  it('says when no phone counts it and its connection is lost, with nothing to release', async () => {
    mount({ answers: { VenueSmartCamera: cameraAnswer({ counter_device_id: null, status: 'OFFLINE', counting_line: doorLine }) } });
    const summary = await screen.findByTestId('camera-summary');
    expect(within(summary).getByTestId('camera-counter')).toHaveTextContent('No phone is counting this camera right now.');
    expect(within(summary).queryByTestId('camera-release')).toBeNull();
    expect(summary).toHaveTextContent('Connection lost');
  });

  it('says a camera just set up and never heard from is starting', async () => {
    mount({ answers: { VenueSmartCamera: cameraAnswer({ counter_device_id: null, last_heartbeat_at: null, status: 'OFFLINE', counting_line: doorLine }) } });
    const summary = await screen.findByTestId('camera-summary');
    expect(within(summary).getByTestId('camera-status')).toHaveTextContent('Starting');
    expect(summary).toHaveTextContent('Counting starts in a moment.');
    expect(within(summary).queryByTestId('camera-heartbeat')).toBeNull();
  });

  it('says a new camera is waiting for its line instead of calling its connection lost', async () => {
    mount({ answers: { VenueSmartCamera: cameraAnswer({ counter_device_id: null, status: 'OFFLINE' }) } });
    const summary = await screen.findByTestId('camera-summary');
    expect(within(summary).getByTestId('camera-status')).toHaveTextContent('Not counting yet');
    expect(summary).toHaveTextContent('Draw its door line or table boxes and counting starts by itself.');
    expect(summary).not.toHaveTextContent('Connection lost');
    expect(within(summary).queryByTestId('camera-pause')).toBeNull();
  });
});

describe('One camera: pause, resume and release', () => {
  it('pauses an online camera and resumes a paused one', async () => {
    const sent: SentOperation[] = [];
    let status = 'ONLINE';
    mount({
      sent,
      answers: {
        VenueSmartCamera: () => cameraAnswer({ status, counting_line: doorLine }),
        SetVenueSmartCameraStatus: (vars) => {
          status = String(vars.status);
          return m({ setVenueCameraStatus: camera({ status, counting_line: doorLine }) });
        },
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Pause counting' }));
    expect(await screen.findByRole('button', { name: 'Resume counting' })).toBeInTheDocument();
    expect(screen.getByTestId('camera-status')).toHaveTextContent('Paused');
    fireEvent.click(screen.getByRole('button', { name: 'Resume counting' }));
    expect(await screen.findByRole('button', { name: 'Pause counting' })).toBeInTheDocument();
    expect(sentAs(sent, 'SetVenueSmartCameraStatus')).toEqual([
      { id: 'cam-1', status: 'PAUSED' },
      { id: 'cam-1', status: 'ONLINE' },
    ]);
  });

  it('frees the counting phone, then reads the camera again', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { VenueSmartCamera: cameraAnswer({ counting_line: doorLine }), ReleaseVenueSmartCameraCounter: m({ releaseVenueCameraCounter: true }) } });
    fireEvent.click(await screen.findByTestId('camera-release'));
    await waitFor(() => expect(sentAs(sent, 'ReleaseVenueSmartCameraCounter')).toEqual([{ id: 'cam-1' }]));
    await waitFor(() => expect(sentAs(sent, 'VenueSmartCamera')).toHaveLength(2));
  });

  it('says why a change did not go through, and reads nothing again', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { VenueSmartCamera: cameraAnswer({ counting_line: doorLine }), ReleaseVenueSmartCameraCounter: serverError('CONFLICT', 'The phone is mid-count') } });
    fireEvent.click(await screen.findByTestId('camera-release'));
    expect(await screen.findByTestId('camera-summary-error')).toHaveTextContent('The phone is mid-count');
    expect(sentAs(sent, 'VenueSmartCamera')).toHaveLength(1);
  });
});

describe('One camera: local AI settings', () => {
  it('saves a new speed with every other setting as it was', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { VenueSmartCamera: cameraAnswer(), SetVenueSmartCameraSettings: m({ setVenueCameraSettings: camera({ settings: { ...camera().settings, fps: 15 } }) }) } });
    await openMore();
    const settings = await screen.findByTestId('camera-settings');
    fireEvent.mouseDown(within(settings).getByRole('combobox', { name: 'How often it looks' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Often (busy doors)' }));
    await waitFor(() =>
      expect(sentAs(sent, 'SetVenueSmartCameraSettings')).toEqual([
        { id: 'cam-1', settings: { fps: 15, save_clips: false, microphone: false, auto_reconnect: true, sync_counts_only: true } },
      ]),
    );
  });

  it('flips one switch at a time and shows a refusal', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { VenueSmartCamera: cameraAnswer(), SetVenueSmartCameraSettings: serverError('BAD_USER_INPUT', 'Clips are not allowed') } });
    await openMore();
    const clips = await screen.findByTestId('camera-setting-save_clips');
    expect(within(screen.getByTestId('camera-setting-sync_counts_only')).getByRole('switch')).toBeChecked();
    fireEvent.click(within(clips).getByRole('switch'));
    expect(await screen.findByTestId('camera-settings-error')).toHaveTextContent('Clips are not allowed');
    expect(sentAs(sent, 'SetVenueSmartCameraSettings')[0]).toEqual({
      id: 'cam-1',
      settings: { fps: 10, save_clips: true, microphone: false, auto_reconnect: true, sync_counts_only: true },
    });
  });
});

describe('One camera: rename and delete', () => {
  it('renames it, sending back everything else as the server holds it', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { VenueSmartCamera: cameraAnswer(), SaveVenueSmartCamera: m({ saveVenueCameraSource: camera({ name: 'Side door' }) }) } });
    await openMore();
    const form = await screen.findByTestId('camera-name-form');
    fireEvent.change(within(form).getByLabelText(/Camera name/), { target: { value: '  Side door ' } });
    fireEvent.click(within(form).getByTestId('camera-rename'));
    await waitFor(() => expect(sentAs(sent, 'SaveVenueSmartCamera')).toHaveLength(1));
    const [{ input }] = sentAs(sent, 'SaveVenueSmartCamera') as [{ input: Record<string, unknown> }];
    expect(input).toMatchObject({ id: 'cam-1', name: 'Side door', area: 'Main door', kind: 'IP', purpose: 'ENTRY', processor_device_id: 'd-9', is_primary: true });
    expect(input.network).toMatchObject({ host: '192.168.1.20', port: 554, path: '/stream1' });
    expect(input.network).not.toHaveProperty('__typename');
  });

  it('refuses an empty name', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { VenueSmartCamera: cameraAnswer() } });
    await openMore();
    const form = await screen.findByTestId('camera-name-form');
    fireEvent.change(within(form).getByLabelText(/Camera name/), { target: { value: ' ' } });
    fireEvent.click(within(form).getByTestId('camera-rename'));
    expect(await within(form).findByText('Give the camera a name')).toBeInTheDocument();
    expect(sentAs(sent, 'SaveVenueSmartCamera')).toHaveLength(0);
  });

  it('deletes only after the owner confirms, then goes back to the cameras', async () => {
    const sent: SentOperation[] = [];
    const host = mount({ sent, answers: { VenueSmartCamera: cameraAnswer(), DeleteVenueSmartCamera: m({ deleteVenueCameraSource: true }) } });
    await openMore();
    fireEvent.click(await screen.findByTestId('camera-delete'));
    const ask = await screen.findByRole('dialog', { name: 'Delete Front door?' });
    expect(ask).toHaveTextContent('Its past counts stay in your reports.');
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Delete Front door?' })).toBeNull());
    expect(sentAs(sent, 'DeleteVenueSmartCamera')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('camera-delete'));
    const confirm = within(await screen.findByRole('dialog', { name: 'Delete Front door?' })).getByRole('button', { name: 'Delete' });
    expect(confirm).toHaveClass('MuiButton-outlined', 'MuiButton-colorError');
    fireEvent.click(confirm);
    await waitFor(() => expect(host.onNavigate).toHaveBeenCalledWith({ to: 'cameras' }));
    expect(sentAs(sent, 'DeleteVenueSmartCamera')).toEqual([{ id: 'cam-1' }]);
  });

  it('stays with the reason when the delete is refused', async () => {
    const host = mount({ answers: { VenueSmartCamera: cameraAnswer(), DeleteVenueSmartCamera: serverError('FORBIDDEN', 'Not your camera') } });
    await openMore();
    fireEvent.click(await screen.findByTestId('camera-delete'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByTestId('camera-manage-error')).toHaveTextContent('Not your camera');
    expect(host.onNavigate).not.toHaveBeenCalled();
  });
});

describe('One camera: change its address', () => {
  it('saves a network camera’s new address, sending back everything else as the server holds it', async () => {
    const sent: SentOperation[] = [];
    const moved = camera({ network: { ...camera().network, host: '192.168.1.44' } });
    mount({ sent, answers: { VenueSmartCamera: cameraAnswer(), SaveVenueSmartCamera: m({ saveVenueCameraSource: moved }) } });
    await openMore();
    const form = await screen.findByTestId('camera-address-form');
    expect(within(form).getByLabelText(/Camera address/)).toHaveValue('192.168.1.20');
    fireEvent.change(within(form).getByLabelText(/Camera address/), { target: { value: ' 192.168.1.44 ' } });
    fireEvent.click(within(form).getByTestId('camera-address-save'));
    await waitFor(() => expect(sentAs(sent, 'SaveVenueSmartCamera')).toHaveLength(1));
    const [{ input }] = sentAs(sent, 'SaveVenueSmartCamera') as [{ input: Record<string, unknown> }];
    expect(input).toMatchObject({ id: 'cam-1', name: 'Front door', area: 'Main door', kind: 'IP', processor_device_id: 'd-9', is_primary: true });
    expect(input.network).toMatchObject({ host: '192.168.1.44', port: 554, path: '/stream1', channel: null, codec: 'H264' });
    expect(JSON.stringify(input)).not.toMatch(/username|password|__typename/i);
    await waitFor(() => expect(screen.getByLabelText(/Camera address/)).toHaveValue('192.168.1.44'));
  });

  it('shows the reason when the change is refused', async () => {
    mount({ answers: { VenueSmartCamera: cameraAnswer(), SaveVenueSmartCamera: serverError('FORBIDDEN', 'Not your camera') } });
    await openMore();
    fireEvent.click(within(await screen.findByTestId('camera-address-form')).getByTestId('camera-address-save'));
    expect(await screen.findByTestId('camera-manage-error')).toHaveTextContent('Not your camera');
  });

  it('is not offered for a phone camera', async () => {
    mount({ answers: { VenueSmartCamera: cameraAnswer({ kind: 'PHONE', network: null, capture_device_id: 'd-1' }) } });
    await openMore();
    await screen.findByTestId('camera-name-form');
    expect(screen.queryByTestId('camera-address-form')).toBeNull();
  });
});
