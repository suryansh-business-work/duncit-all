import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { VenueCameraKind, VenueCameraPurpose } from '@duncit/gql-types';
import { device, devicesAnswer } from '../../../../__tests__/devices/deviceFixtures';
import { mountPart, STAY_PENDING, VENUE } from '../../../../__tests__/common/floor';
import type { ChoiceOption } from '../../cameraCopy';
import AddCameraForm from './add-camera.form';

const KINDS: ChoiceOption<VenueCameraKind>[] = [
  { value: 'PHONE', label: 'Another phone', hint: 'A paired phone films' },
  { value: 'IP', label: 'IP camera', hint: 'A camera on your network' },
];
const PURPOSES: ChoiceOption<VenueCameraPurpose>[] = [
  { value: 'ENTRY', label: 'Door', hint: 'Counts who comes in' },
  { value: 'TABLES', label: 'Tables', hint: 'Watches the tables' },
];

const mount = ({ purposes = PURPOSES, devicesOn = true, busy = false } = {}) => {
  const onSubmit = vi.fn(async () => undefined);
  const onCancel = vi.fn();
  const onJoined = vi.fn();
  mountPart(<AddCameraForm venueId={VENUE} devicesOn={devicesOn} kinds={KINDS} purposes={purposes} busy={busy} onSubmit={onSubmit} onJoined={onJoined} onCancel={onCancel} />, undefined, {
    answers: {
      VenueSmartDevices: devicesAnswer([], [device({ id: 'd-5', name: 'Door phone', role: 'CAMERA' })]),
      VenueSmartCameras: STAY_PENDING,
    },
  });
  return { onSubmit, onCancel };
};

const next = () => fireEvent.click(screen.getByTestId('add-camera-next'));
/** Another phone's last step is a QR; this picks a phone that joined earlier instead. */
const byHand = () => fireEvent.click(screen.getByTestId('pair-camera-added'));

describe('AddCameraForm', () => {
  it('moves on only once a step is answered, and sends a phone door camera with its door and device', async () => {
    const { onSubmit } = mount();
    expect(screen.getByTestId('add-camera-next')).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: /Another phone/ }));
    next();
    expect(screen.getByTestId('add-camera-step')).toHaveTextContent('Step 2 of 3');
    fireEvent.click(screen.getByRole('radio', { name: /Door/ }));
    next();
    byHand();
    fireEvent.change(screen.getByLabelText(/Camera name/), { target: { value: 'Front door' } });
    fireEvent.change(screen.getByLabelText(/Which door/), { target: { value: 'Main door' } });
    fireEvent.click(await screen.findByRole('radio', { name: /Door phone/ }));
    expect(screen.queryByTestId('camera-network')).toBeNull();
    fireEvent.click(screen.getByTestId('add-camera-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ kind: 'PHONE', purpose: 'ENTRY', name: 'Front door', door: 'Main door', device_id: 'd-5' }), expect.anything());
  });

  it('says counting is switched off when no purpose is on, and cannot move past it', () => {
    mount({ purposes: [] });
    fireEvent.click(screen.getByRole('radio', { name: /IP camera/ }));
    next();
    expect(screen.getByTestId('add-camera-purpose-off')).toBeInTheDocument();
    expect(screen.getByTestId('add-camera-next')).toBeDisabled();
  });

  it('asks for the network address of an IP camera, and says devices are off when they are', () => {
    mount({ devicesOn: false });
    fireEvent.click(screen.getByRole('radio', { name: /IP camera/ }));
    next();
    fireEvent.click(screen.getByRole('radio', { name: /Tables/ }));
    next();
    expect(screen.getByTestId('camera-network')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Which door/)).toBeNull();
    expect(screen.getByTestId('camera-devices-off')).toBeInTheDocument();
  });

  it('cancels from the first step and steps back from the others', () => {
    const { onCancel } = mount();
    fireEvent.click(screen.getByRole('radio', { name: /Another phone/ }));
    next();
    fireEvent.click(screen.getByTestId('add-camera-back'));
    expect(screen.getByTestId('add-camera-step')).toHaveTextContent('Step 1 of 3');
    expect(onCancel).not.toHaveBeenCalled();
    // Back from the phone picked by hand, and forward again: the QR is offered first every time.
    next();
    fireEvent.click(screen.getByRole('radio', { name: /Tables/ }));
    next();
    byHand();
    expect(screen.getByLabelText(/Camera name/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('add-camera-back'));
    next();
    expect(screen.getByTestId('pair-camera')).toBeInTheDocument();
    expect(screen.queryByTestId('add-camera-save')).toBeNull();
    fireEvent.click(screen.getByTestId('add-camera-back'));
    fireEvent.click(screen.getByTestId('add-camera-back'));
    fireEvent.click(screen.getByTestId('add-camera-back'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('locks Back and Save while the camera is with the server', () => {
    mount({ busy: true });
    fireEvent.click(screen.getByRole('radio', { name: /Another phone/ }));
    next();
    fireEvent.click(within(screen.getByTestId('add-camera-form')).getByRole('radio', { name: /Door/ }));
    next();
    byHand();
    expect(screen.getByTestId('add-camera-back')).toBeDisabled();
    expect(screen.getByTestId('add-camera-save')).toBeDisabled();
  });
});
