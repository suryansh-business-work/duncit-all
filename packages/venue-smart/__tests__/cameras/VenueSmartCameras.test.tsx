import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { m, sentAs, serverError, STAY_PENDING, VENUE, type ScriptedResult, type SentOperation } from '../common/floor';
import { devicesAnswer } from '../devices/deviceFixtures';
import { camera } from './cameraFixtures';
import { list, mountCameras as mount, next, openAdd, phone, processor, row, without } from './camerasMount';

/** The list's own rule, at any width, for every row after the first. */
const rowHairline = (list: HTMLElement) => {
  const doubled = Array.from(list.classList, (name) => `.${name}.${name}>*+*`);
  const rules = Array.from(document.styleSheets).flatMap((sheet) => Array.from(sheet.cssRules));
  return rules
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule)
    .find((rule) => doubled.includes(rule.selectorText.replaceAll(' ', '')))?.style;
};

describe('Cameras tool: the list', () => {
  it('shows the calm notice while no camera kind is on', async () => {
    mount({ flags: without(VENUE_SMART_FLAGS.PHONE_CAMERAS, VENUE_SMART_FLAGS.NETWORK_CAMERAS) });
    expect(await screen.findByTestId('venue-smart-cameras-off')).toBeInTheDocument();
  });

  it('opens while only phone cameras are on', async () => {
    mount({ flags: [VENUE_SMART_FLAGS.PHONE_CAMERAS], answers: { VenueSmartCameras: list() } });
    expect(await screen.findByTestId('camera-cam-1')).toBeInTheDocument();
  });

  it('waits on a spinner while the flag list is still coming', () => {
    mount({ answers: { PublicFeatureFlags: STAY_PENDING } });
    expect(screen.getByTestId('venue-smart-cameras-loading')).toBeInTheDocument();
  });

  it('lists each camera with what it watches, its kind and state, and opens one through the host', async () => {
    const host = mount({ answers: { VenueSmartCameras: list([row(), row({ id: 'cam-2', name: 'Window', kind: 'PHONE', purpose: 'TABLES', status: 'LOST' }), row({ id: 'cam-3', name: 'Terrace', purpose: 'TABLES', status: 'OFFLINE' })]) } });
    const first = await screen.findByTestId('camera-cam-1');
    expect(first).toHaveTextContent('Front door');
    expect(first).toHaveTextContent('Door · IP camera');
    expect(first).toHaveTextContent('Online');
    expect(screen.getByTestId('camera-cam-2')).toHaveTextContent('Tables · Another phone');
    expect(screen.getByTestId('camera-cam-2')).toHaveTextContent('Video lost');
    expect(screen.getByTestId('camera-cam-3')).toHaveTextContent('Not counting yet');
    // A hairline between the rows, none above the first. A browser lets the list's doubled class outrank
    // the button's own `border: 0`; jsdom does not, so read the list's rule itself.
    expect(rowHairline(screen.getByTestId('cameras-list'))?.borderTopWidth).toBe('1px');
    fireEvent.click(screen.getByTestId('camera-cam-2'));
    expect(host.onNavigate).toHaveBeenCalledWith({ to: 'camera', id: 'cam-2' });
  });

  it('says there are no cameras yet', async () => {
    mount({ answers: { VenueSmartCameras: list([]) } });
    expect(await screen.findByTestId('cameras-empty')).toHaveTextContent('No cameras yet');
  });

  it('shows a failed read with Try again, and the switched-off notice for FEATURE_DISABLED', async () => {
    let answer: ScriptedResult = serverError('INTERNAL', 'Cameras are down');
    mount({ answers: { VenueSmartCameras: () => answer } });
    const alert = await screen.findByTestId('cameras-error');
    expect(alert).toHaveTextContent('Cameras are down');
    answer = serverError('FEATURE_DISABLED', 'off');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('cameras-off')).toBeInTheDocument();
  });
});

describe('Cameras tool: adding a network camera', () => {
  it('walks the three steps and saves an IP camera with no username or password, then opens it', async () => {
    const sent: SentOperation[] = [];
    const host = mount({
      sent,
      answers: { VenueSmartCameras: list([]), VenueSmartDevices: devicesAnswer([], [processor]), SaveVenueSmartCamera: m({ saveVenueCameraSource: camera({ id: 'cam-7' }) }) },
    });
    const dialog = await openAdd();
    expect(within(dialog).getByTestId('add-camera-step')).toHaveTextContent('Step 1 of 3');
    // A phone becomes a camera from Venue Studio on that phone, so the web never offers This phone.
    expect(within(dialog).queryByRole('radio', { name: /This phone/ })).toBeNull();
    expect(screen.getByTestId('add-camera-next')).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('radio', { name: /IP camera/ }));
    next();
    expect(within(dialog).getByTestId('add-camera-step')).toHaveTextContent('Step 2 of 3');
    expect(screen.getByTestId('add-camera-next')).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('radio', { name: /Door/ }));
    next();
    expect(await within(dialog).findByText('Which device runs it?')).toBeInTheDocument();
    expect(within(dialog).getByTestId('camera-password-stays')).toHaveTextContent('never reach Duncit');
    expect(within(dialog).queryByLabelText(/password/i)).toBeNull();
    expect(within(dialog).queryByLabelText(/user/i)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/Camera name/), { target: { value: 'Front door' } });
    fireEvent.change(within(dialog).getByLabelText(/Which door/), { target: { value: 'Main door' } });
    fireEvent.click(await within(dialog).findByRole('radio', { name: /AI box/ }));
    fireEvent.change(within(dialog).getByLabelText(/Camera address/), { target: { value: '192.168.1.20' } });
    fireEvent.change(within(dialog).getByLabelText(/^Port/), { target: { value: '8554' } });
    fireEvent.change(within(dialog).getByLabelText(/Stream path/), { target: { value: '/live' } });
    fireEvent.click(within(dialog).getByTestId('add-camera-save'));
    await waitFor(() => expect(host.onNavigate).toHaveBeenCalledWith({ to: 'camera', id: 'cam-7' }));
    const [{ input }] = sentAs(sent, 'SaveVenueSmartCamera') as [{ input: Record<string, unknown> }];
    expect(input).toMatchObject({
      venue_id: VENUE,
      name: 'Front door',
      area: 'Main door',
      is_primary: true,
      kind: 'IP',
      purpose: 'ENTRY',
      processor_device_id: 'd-9',
      network: { host: '192.168.1.20', port: 8554, path: '/live' },
    });
    expect(JSON.stringify(input)).not.toMatch(/password|username/i);
  });

  it('refuses an address off the venue network, a bad port and a path with a login, and saves nothing', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { VenueSmartCameras: list([]), VenueSmartDevices: devicesAnswer([], [processor]) } });
    const dialog = await openAdd();
    fireEvent.click(within(dialog).getByRole('radio', { name: /DVR \/ NVR channel/ }));
    next();
    fireEvent.click(within(dialog).getByRole('radio', { name: /Tables/ }));
    next();
    // A tables camera has no door.
    expect(within(dialog).queryByLabelText(/Which door/)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/Camera address/), { target: { value: '8.8.8.8' } });
    fireEvent.change(within(dialog).getByLabelText(/^Port/), { target: { value: '70000' } });
    fireEvent.change(within(dialog).getByLabelText(/Stream path/), { target: { value: 'rtsp://admin:pw@cam' } });
    fireEvent.click(within(dialog).getByTestId('add-camera-save'));
    expect(await within(dialog).findByText('Give the camera a name')).toBeInTheDocument();
    expect(within(dialog).getByText('Use the camera address on your venue network, e.g. 192.168.1.20')).toBeInTheDocument();
    expect(within(dialog).getByText('Use a port from 1 to 65535')).toBeInTheDocument();
    expect(within(dialog).getByText('Start with / and leave out any username or password')).toBeInTheDocument();
    expect(within(dialog).getByText('Use a channel from 1 to 256')).toBeInTheDocument();
    expect(within(dialog).getByTestId('camera-device-error')).toHaveTextContent('Choose a device');
    expect(sentAs(sent, 'SaveVenueSmartCamera')).toHaveLength(0);
  });

  it('cannot be closed with Escape while the camera is being saved', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, answers: { VenueSmartCameras: list([]), VenueSmartDevices: devicesAnswer([], [phone]), SaveVenueSmartCamera: STAY_PENDING } });
    const dialog = await openAdd();
    fireEvent.click(within(dialog).getByRole('radio', { name: /Another phone/ }));
    next();
    fireEvent.click(within(dialog).getByRole('radio', { name: /Door/ }));
    next();
    fireEvent.click(within(dialog).getByTestId('pair-camera-added'));
    fireEvent.change(within(dialog).getByLabelText(/Camera name/), { target: { value: 'Back door' } });
    fireEvent.click(await within(dialog).findByRole('radio', { name: /Door phone/ }));
    fireEvent.click(within(dialog).getByTestId('add-camera-save'));
    await waitFor(() => expect(sentAs(sent, 'SaveVenueSmartCamera')).toHaveLength(1));
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.getByTestId('add-camera')).toBeInTheDocument();
  });

  it('keeps the dialog open with the server refusal, and steps back and cancels', async () => {
    const host = mount({ answers: { VenueSmartCameras: list([]), VenueSmartDevices: devicesAnswer([], [phone]), SaveVenueSmartCamera: serverError('LIMIT', 'Too many cameras') } });
    const dialog = await openAdd();
    fireEvent.click(within(dialog).getByRole('radio', { name: /Another phone/ }));
    next();
    fireEvent.click(within(dialog).getByRole('radio', { name: /Door/ }));
    next();
    fireEvent.click(within(dialog).getByTestId('pair-camera-added'));
    expect(await within(dialog).findByText('Which phone films?')).toBeInTheDocument();
    expect(within(dialog).queryByTestId('camera-network')).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/Camera name/), { target: { value: 'Back door' } });
    fireEvent.click(await within(dialog).findByRole('radio', { name: /Door phone/ }));
    fireEvent.click(within(dialog).getByTestId('add-camera-save'));
    expect(await within(dialog).findByTestId('add-camera-error')).toHaveTextContent('Too many cameras');
    expect(host.onNavigate).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Back' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Back' }));
    expect(within(dialog).getByTestId('add-camera-step')).toHaveTextContent('Step 1 of 3');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('add-camera')).toBeNull());
  });

  it('says counting is switched off when neither door nor table counting is on', async () => {
    mount({ flags: [VENUE_SMART_FLAGS.NETWORK_CAMERAS, VENUE_SMART_FLAGS.DEVICES], answers: { VenueSmartCameras: list([]) } });
    const dialog = await openAdd();
    fireEvent.click(within(dialog).getByRole('radio', { name: /RTSP stream/ }));
    next();
    expect(within(dialog).getByTestId('add-camera-purpose-off')).toHaveTextContent('Counting is switched off');
    expect(screen.getByTestId('add-camera-next')).toBeDisabled();
  });
});
