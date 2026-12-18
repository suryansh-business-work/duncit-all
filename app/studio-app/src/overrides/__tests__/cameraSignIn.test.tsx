import { useForm } from 'react-hook-form';
import { screen } from '@testing-library/react-native';
import { addVenueCameraDefaults } from '@duncit/forms/schemas';
import { logs } from '@duncit/logs';

import { VenueCameraKind, VenueCameraPurpose } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';
import type { AddCameraValues } from '@/venueSmart/cameras/cameraCopy';
import { CAMERA_SIGN_IN_DEFAULTS } from '@/venueSmart/cameras/cameraSignIn.types';
import { TABLE_CAMERA } from '@/venueSmart/cameras/__fixtures__/cameras';
// The member specifier: inside a studio app it is this app's override.
import {
  CameraSignInFields,
  forgetCameraSignIn,
  keepsCameraSignIn,
  rememberCameraSignIn,
} from '@/venueSmart/cameras/cameraSignIn';
import {
  forgetCameraCredentials,
  saveCameraCredentials,
} from '@studio/venueSmart/runtime/lan/credentials';

jest.mock('@studio/venueSmart/runtime/lan/credentials', () => ({
  saveCameraCredentials: jest.fn(),
  forgetCameraCredentials: jest.fn(),
}));

const save = jest.mocked(saveCameraCredentials);
const forget = jest.mocked(forgetCameraCredentials);
const PASSWORD = 'Venue#2026';
const BLANK: AddCameraValues = {
  ...addVenueCameraDefaults<VenueCameraKind, VenueCameraPurpose>(),
  ...CAMERA_SIGN_IN_DEFAULTS,
};
const TYPED: AddCameraValues = {
  ...BLANK,
  kind: VenueCameraKind.Ip,
  host: ' 192.168.1.20 ',
  username: ' admin ',
  password: PASSWORD,
};

let warn: jest.SpyInstance;
beforeEach(() => {
  save.mockReset().mockResolvedValue(undefined);
  forget.mockReset().mockResolvedValue(undefined);
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

function Fields() {
  const { control } = useForm<AddCameraValues>({ defaultValues: BLANK });
  return <CameraSignInFields control={control} />;
}

describe('the sign-in fields', () => {
  it('asks for the camera username and a hidden password, kept only on this phone', () => {
    expect(keepsCameraSignIn).toBe(true);
    renderWithProviders(<Fields />);
    expect(screen.getByLabelText('Camera username')).toBeTruthy();
    expect(screen.getByTestId('field-password').props.secureTextEntry).toBe(true);
    expect(screen.getByTestId('venue-smart-camera-password-note')).toHaveTextContent(
      'Kept only on this phone, in its secure storage. Never sent to Duncit.',
    );
  });
});

describe('rememberCameraSignIn', () => {
  it('keeps a network camera’s sign-in under its address, on the usual port when none was typed', async () => {
    await expect(rememberCameraSignIn(TYPED)).resolves.toBe(true);
    expect(save).toHaveBeenCalledWith('192.168.1.20', 554, {
      username: 'admin',
      password: PASSWORD,
    });
    await rememberCameraSignIn({ ...TYPED, kind: VenueCameraKind.NvrChannel, port: '8554' });
    expect(save).toHaveBeenLastCalledWith('192.168.1.20', 8554, expect.anything());
  });

  it('keeps nothing without a username, or for a phone camera', async () => {
    await expect(rememberCameraSignIn({ ...TYPED, username: '  ' })).resolves.toBe(true);
    await expect(rememberCameraSignIn({ ...TYPED, kind: VenueCameraKind.Phone })).resolves.toBe(
      true,
    );
    await expect(rememberCameraSignIn({ ...TYPED, kind: 'THIS_PHONE' })).resolves.toBe(true);
    expect(save).not.toHaveBeenCalled();
  });

  it('says the phone could not keep it, logging only the error name', async () => {
    save.mockRejectedValueOnce(new TypeError(`could not write ${PASSWORD}`));
    await expect(rememberCameraSignIn(TYPED)).resolves.toBe(false);
    expect(warn).toHaveBeenCalledWith('venue-smart', 'cameraSignInSave', { name: 'TypeError' });
    save.mockRejectedValueOnce('keystore locked');
    await expect(rememberCameraSignIn(TYPED)).resolves.toBe(false);
    expect(warn).toHaveBeenLastCalledWith('venue-smart', 'cameraSignInSave', { name: 'unknown' });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(PASSWORD);
  });
});

describe('forgetCameraSignIn', () => {
  it('drops a removed network camera’s sign-in from this phone', async () => {
    await forgetCameraSignIn(TABLE_CAMERA);
    expect(forget).toHaveBeenCalledWith(TABLE_CAMERA.network?.host, TABLE_CAMERA.network?.port);
  });

  it('has nothing to drop for a phone camera or a camera with no address', async () => {
    await forgetCameraSignIn({ kind: VenueCameraKind.Phone, network: null });
    await forgetCameraSignIn({ kind: VenueCameraKind.Ip, network: null });
    expect(forget).not.toHaveBeenCalled();
  });

  it('logs a store error by name and never fails the removal', async () => {
    forget.mockRejectedValueOnce(new Error('keystore'));
    await expect(forgetCameraSignIn(TABLE_CAMERA)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith('venue-smart', 'cameraSignInForget', { name: 'Error' });
  });
});
