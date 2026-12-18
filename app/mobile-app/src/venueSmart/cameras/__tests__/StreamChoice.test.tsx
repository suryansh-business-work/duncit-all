import { useForm } from 'react-hook-form';
import { fireEvent, screen } from '@testing-library/react-native';
import { addVenueCameraDefaults } from '@duncit/forms/schemas';

import { VenueCameraKind, VenueCameraPurpose } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import type { AddCameraValues } from '../cameraCopy';
import { CAMERA_SIGN_IN_DEFAULTS } from '../cameraSignIn.types';
import { NetworkFields } from '../NetworkFields';

function Form({
  kind,
  path = '',
  channel = '',
  adding = true,
}: Readonly<{ kind: VenueCameraKind; path?: string; channel?: string; adding?: boolean }>) {
  const { control, setValue } = useForm<AddCameraValues>({
    defaultValues: {
      ...addVenueCameraDefaults<VenueCameraKind, VenueCameraPurpose>(),
      ...CAMERA_SIGN_IN_DEFAULTS,
      path,
      channel,
    },
  });
  return <NetworkFields control={control} setValue={setValue} kind={kind} adding={adding} />;
}

const path = () => screen.getByTestId('field-path').props.value;
const pick = (what: string) => fireEvent.press(screen.getByTestId(`venue-smart-camera-${what}`));
const chosen = (what: string) =>
  screen.getByTestId(`venue-smart-camera-${what}`).props['aria-checked'];

it('fills the light stream for a maker, switches to the main one, and clears it on Other', () => {
  renderWithProviders(<Form kind={VenueCameraKind.Ip} />);
  expect(chosen('brand-OTHER')).toBe(true);
  expect(screen.queryByTestId('venue-smart-camera-stream')).toBeNull();
  pick('brand-HIKVISION');
  expect(path()).toBe('/Streaming/Channels/102');
  expect(chosen('stream-SUB')).toBe(true);
  pick('stream-MAIN');
  expect(path()).toBe('/Streaming/Channels/101');
  pick('brand-TPLINK');
  expect(path()).toBe('/stream1');
  pick('brand-OTHER');
  expect(path()).toBe('');
});

it('reads a saved path back as its maker and stream, and keeps its channel', () => {
  renderWithProviders(<Form kind={VenueCameraKind.Rtsp} path="/unicast/c4/s0/live" />);
  expect(chosen('brand-UNIVIEW')).toBe(true);
  pick('stream-SUB');
  expect(path()).toBe('/unicast/c4/s1/live');
});

it('moves a recorder’s path to the first channel typed, and leaves an unknown path alone', () => {
  renderWithProviders(<Form kind={VenueCameraKind.NvrChannel} />);
  expect(screen.queryByTestId('venue-smart-camera-brand-TPLINK')).toBeNull();
  fireEvent.changeText(screen.getByTestId('field-channel'), '3-5');
  expect(path()).toBe('');
  pick('brand-DAHUA');
  expect(path()).toBe('/cam/realmonitor?channel=3&subtype=1');
  fireEvent.changeText(screen.getByTestId('field-channel'), '7');
  expect(path()).toBe('/cam/realmonitor?channel=7&subtype=1');
});

it('does not touch a saved recorder path on opening, and takes one channel there', () => {
  renderWithProviders(
    <Form
      kind={VenueCameraKind.NvrChannel}
      path="/Streaming/Channels/3301"
      channel="1"
      adding={false}
    />,
  );
  expect(path()).toBe('/Streaming/Channels/3301');
  fireEvent.changeText(screen.getByTestId('field-channel'), '1-4');
  expect(screen.getByTestId('field-channel').props.value).toBe('14');
});

it('shows a path no recorder here uses as Other', () => {
  renderWithProviders(<Form kind={VenueCameraKind.NvrChannel} path="/stream1" />);
  expect(chosen('brand-OTHER')).toBe(true);
});
