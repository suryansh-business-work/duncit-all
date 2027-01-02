import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { asPhone } from '../common/phoneWidth';
import { m, sentAs, serverError, type SentOperation } from '../common/floor';
import { camera, cameraAnswer, mountCamera, openMore } from './cameraFixtures';
import { list, mountCameras } from './camerasMount';

afterEach(() => vi.unstubAllGlobals());

describe('Cameras on a phone', () => {
  it('gives each camera row its icon disc, as the app lists them', async () => {
    asPhone();
    mountCameras({ answers: { VenueSmartCameras: list() } });
    expect(within(await screen.findByTestId('camera-cam-1')).getByTestId('VideocamIcon')).toBeTruthy();
  });
});

describe('A camera’s changes on a phone', () => {
  it('are rows that show the name and say what a new address keeps, with no fields on the page', async () => {
    asPhone();
    mountCamera({ answers: { VenueSmartCamera: cameraAnswer() } });
    await openMore();
    expect(screen.getByTestId('camera-row-rename')).toHaveTextContent('RenameFront door');
    expect(screen.getByTestId('camera-row-address')).toHaveTextContent(/Change address.*past counts stay/);
    // A hairline between the two rows, none above the first.
    expect(getComputedStyle(screen.getByTestId('camera-row-address')).borderTopWidth).toBe('1px');
    expect(getComputedStyle(screen.getByTestId('camera-row-rename')).borderTopWidth).not.toBe('1px');
    expect(screen.queryByTestId('camera-name-form')).toBeNull();
    expect(screen.queryByTestId('camera-address-form')).toBeNull();
    expect(screen.getByTestId('camera-rows').contains(screen.getByTestId('camera-delete'))).toBe(false);
  });

  it('offer no address for a phone camera', async () => {
    asPhone();
    mountCamera({ answers: { VenueSmartCamera: cameraAnswer({ kind: 'PHONE', network: null, capture_device_id: 'd-1' }) } });
    await openMore();
    expect(screen.getByTestId('camera-row-rename')).toBeTruthy();
    expect(screen.queryByTestId('camera-row-address')).toBeNull();
  });

  it('rename in a dialog that Cancel leaves and Save closes once the server took it', async () => {
    asPhone();
    const sent: SentOperation[] = [];
    mountCamera({ sent, answers: { VenueSmartCamera: cameraAnswer(), SaveVenueSmartCamera: m({ saveVenueCameraSource: camera({ name: 'Side door' }) }) } });
    await openMore();
    fireEvent.click(screen.getByTestId('camera-row-rename'));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Rename' })).getByTestId('camera-rename-cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sentAs(sent, 'SaveVenueSmartCamera')).toHaveLength(0);

    fireEvent.click(screen.getByTestId('camera-row-rename'));
    const dialog = await screen.findByRole('dialog', { name: 'Rename' });
    fireEvent.change(within(dialog).getByLabelText(/Camera name/), { target: { value: ' Side door ' } });
    fireEvent.click(within(dialog).getByTestId('camera-rename'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sentAs(sent, 'SaveVenueSmartCamera')).toEqual([{ input: expect.objectContaining({ id: 'cam-1', name: 'Side door' }) }]);
  });

  it('save a new address from its dialog', async () => {
    asPhone();
    const sent: SentOperation[] = [];
    mountCamera({ sent, answers: { VenueSmartCamera: cameraAnswer(), SaveVenueSmartCamera: m({ saveVenueCameraSource: camera() }) } });
    await openMore();
    fireEvent.click(screen.getByTestId('camera-row-address'));
    const dialog = await screen.findByRole('dialog', { name: 'Change address' });
    fireEvent.change(within(dialog).getByLabelText(/Camera address/), { target: { value: '192.168.1.44' } });
    fireEvent.click(within(dialog).getByTestId('camera-address-save'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sentAs(sent, 'SaveVenueSmartCamera')).toEqual([{ input: expect.objectContaining({ network: expect.objectContaining({ host: '192.168.1.44' }) }) }]);
  });

  it.each([
    ['camera-row-rename', 'camera-rename'],
    ['camera-row-address', 'camera-address-save'],
  ])('keep the dialog of %s open with the reason when refused', async (row, save) => {
    asPhone();
    mountCamera({ answers: { VenueSmartCamera: cameraAnswer(), SaveVenueSmartCamera: serverError('FORBIDDEN', 'Not your camera') } });
    await openMore();
    fireEvent.click(screen.getByTestId(row));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByTestId(save));
    expect(await within(dialog).findByTestId('camera-edit-error')).toHaveTextContent('Not your camera');
  });

  it('say under Delete why it was refused', async () => {
    asPhone();
    mountCamera({ answers: { VenueSmartCamera: cameraAnswer(), DeleteVenueSmartCamera: serverError('FORBIDDEN', 'Not your camera') } });
    await openMore();
    fireEvent.click(screen.getByTestId('camera-delete'));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Delete Front door?' })).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByTestId('camera-manage-error')).toHaveTextContent('Not your camera');
  });
});
