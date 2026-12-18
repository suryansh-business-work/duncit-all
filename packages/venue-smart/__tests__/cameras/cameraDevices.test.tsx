import { describe, expect, it } from 'vitest';
import { fireEvent, within } from '@testing-library/react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { sentAs, serverError, type ScriptedResult, type SentOperation } from '../common/floor';
import { device, devicesAnswer } from '../devices/deviceFixtures';
import { list, mountCameras as mount, next, openAdd, processor, without } from './camerasMount';

describe('Cameras tool: which device runs it', () => {
  const toStepThree = async () => {
    const dialog = await openAdd();
    fireEvent.click(within(dialog).getByRole('radio', { name: /IP camera/ }));
    next();
    fireEvent.click(within(dialog).getByRole('radio', { name: /Door/ }));
    next();
    return dialog;
  };

  it('sends the owner to Devices when no device is paired yet', async () => {
    const host = mount({ answers: { VenueSmartCameras: list([]), VenueSmartDevices: devicesAnswer([device()], []) } });
    const dialog = await toStepThree();
    const none = await within(dialog).findByTestId('camera-no-devices');
    expect(none).toHaveTextContent('No camera phone is paired yet');
    fireEvent.click(within(none).getByRole('button', { name: 'Add a device' }));
    expect(host.onNavigate).toHaveBeenCalledWith({ to: 'devices' });
  });

  it('says devices are switched off, and asks for none, while Devices is off', async () => {
    const sent: SentOperation[] = [];
    mount({ sent, flags: without(VENUE_SMART_FLAGS.DEVICES), answers: { VenueSmartCameras: list([]) } });
    const dialog = await toStepThree();
    expect(within(dialog).getByTestId('camera-devices-off')).toHaveTextContent('Phones and tablets are switched off');
    expect(sentAs(sent, 'VenueSmartDevices')).toHaveLength(0);
  });

  it('says devices are switched off when the server answers FEATURE_DISABLED', async () => {
    mount({ answers: { VenueSmartCameras: list([]), VenueSmartDevices: serverError('FEATURE_DISABLED', 'off') } });
    const dialog = await toStepThree();
    expect(await within(dialog).findByTestId('camera-devices-off')).toBeInTheDocument();
  });

  it('shows a failed device read with its own Try again', async () => {
    let answer: ScriptedResult = serverError('INTERNAL', 'Devices are down');
    mount({ answers: { VenueSmartCameras: list([]), VenueSmartDevices: () => answer } });
    const dialog = await toStepThree();
    const alert = await within(dialog).findByTestId('camera-devices-error');
    expect(alert).toHaveTextContent('Devices are down');
    answer = devicesAnswer([], [processor]);
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await within(dialog).findByRole('radio', { name: /AI box/ })).toBeInTheDocument();
  });
});
