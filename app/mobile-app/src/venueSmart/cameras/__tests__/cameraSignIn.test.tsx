import { useForm } from 'react-hook-form';
import { screen } from '@testing-library/react-native';
import { addVenueCameraDefaults } from '@duncit/forms/schemas';

import { VenueCameraKind, VenueCameraPurpose } from '@/generated/graphql/graphql';
import * as secureStorage from '@/services/secure-storage';
import { renderWithProviders } from '@/utils/test-utils';

import type { AddCameraValues } from '../cameraCopy';
import {
  CameraSignInFields,
  forgetCameraSignIn,
  keepsCameraSignIn,
  rememberCameraSignIn,
} from '../cameraSignIn';
import { CAMERA_SIGN_IN_DEFAULTS, cameraPortOf } from '../cameraSignIn.types';
import { TABLE_CAMERA } from '../__fixtures__/cameras';

const TYPED: AddCameraValues = {
  ...addVenueCameraDefaults<VenueCameraKind, VenueCameraPurpose>(),
  kind: VenueCameraKind.Ip,
  host: '192.168.1.20',
  username: 'admin',
  password: 'Venue#2026',
};

function Fields() {
  const { control } = useForm<AddCameraValues>({
    defaultValues: {
      ...addVenueCameraDefaults<VenueCameraKind, VenueCameraPurpose>(),
      ...CAMERA_SIGN_IN_DEFAULTS,
    },
  });
  return <CameraSignInFields control={control} />;
}

describe('a camera sign-in in the Duncit app', () => {
  it('offers no fields and says where the username and password are typed', () => {
    renderWithProviders(<Fields />);
    expect(screen.getByTestId('venue-smart-camera-password-note')).toHaveTextContent(
      /typed on the phone that runs it/,
    );
    expect(screen.queryByTestId('field-username')).toBeNull();
    expect(screen.queryByTestId('field-password')).toBeNull();
  });

  it('keeps and forgets nothing on this phone', async () => {
    const set = jest.spyOn(secureStorage, 'setItem');
    const remove = jest.spyOn(secureStorage, 'removeItem');
    expect(keepsCameraSignIn).toBe(false);
    await expect(rememberCameraSignIn(TYPED)).resolves.toBe(true);
    await expect(forgetCameraSignIn(TABLE_CAMERA)).resolves.toBeUndefined();
    expect(set).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});

describe('cameraPortOf', () => {
  it('reads a typed or saved port, and 554 when there is none', () => {
    expect(cameraPortOf('8554')).toBe(8554);
    expect(cameraPortOf(37777)).toBe(37777);
    expect(cameraPortOf('')).toBe(554);
    expect(cameraPortOf(null)).toBe(554);
  });
});
