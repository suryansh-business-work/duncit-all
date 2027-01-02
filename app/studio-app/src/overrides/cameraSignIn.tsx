import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { logs } from '@duncit/logs';
import { isVenueNetworkCameraKind } from '@duncit/utils';

import { spacing } from '@duncit/auth-tokens';
import { FormTextField } from '@/components/FormTextField';
import { useThemeColors } from '@/hooks/useThemeColors';
import {
  cameraPortOf,
  type CameraSignInFieldsComponent,
  type ForgetCameraSignIn,
  type RememberCameraSignIn,
} from '@/venueSmart/cameras/cameraSignIn.types';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';
import {
  forgetCameraCredentials,
  saveCameraCredentials,
} from '@studio/venueSmart/runtime/lan/credentials';

/*
  What `@/venueSmart/cameras/cameraSignIn` means inside Venue Studio (metro,
  jest and tsconfig point that one specifier here): a network camera's
  username and password are typed in Add a camera and kept in THIS phone's
  secure store, one entry per address (runtime/lan/credentials.ts) — for the
  stream check and the camera runtime. They are never logged and never put in a
  GraphQL variable: the camera's input is built from its address fields only.
*/

/** The camera's username and password, and where they stay. */
export const CameraSignInFields: CameraSignInFieldsComponent = ({ control }) => {
  const { t } = useStudioCopy();
  const { muted } = useThemeColors();
  return (
    <YStack gap={spacing.md}>
      <FormTextField
        control={control}
        name="username"
        label={t('venueSmartCameras.cameras.form.username')}
        autoCapitalize="none"
        autoComplete="off"
        textContentType="none"
      />
      <FormTextField
        control={control}
        name="password"
        label={t('venueSmartCameras.cameras.form.password')}
        autoCapitalize="none"
        autoComplete="off"
        textContentType="none"
        secureTextEntry
      />
      <XStack gap={8} alignItems="center">
        <MaterialIcons name="lock-outline" size={18} color={muted} />
        <Text testID="venue-smart-camera-password-note" flex={1} fontSize={13} color="$muted">
          {t('venueSmartCameras.cameras.form.signInStays')}
        </Text>
      </XStack>
    </YStack>
  );
};

/** This phone keeps sign-ins, so one read from a camera's QR fills the fields below. */
export const keepsCameraSignIn: boolean = true;

/** The name of what went wrong, never its message (a store error can echo what it was given). */
const errorName = (error: unknown) => (error instanceof Error ? error.name : 'unknown');

/**
 * Keeps a network camera's typed sign-in on this phone, under its address.
 * Nothing typed (or not a network camera) keeps nothing and leaves any sign-in
 * this phone already has for that address. False when the store refused.
 */
export const rememberCameraSignIn: RememberCameraSignIn = async (values) => {
  const username = values.username.trim();
  if (!isVenueNetworkCameraKind(values.kind) || !username) return true;
  try {
    await saveCameraCredentials(values.host.trim(), cameraPortOf(values.port), {
      username,
      password: values.password,
    });
    return true;
  } catch (error) {
    logs.mobileApp.warn('venue-smart', 'cameraSignInSave', { name: errorName(error) });
    return false;
  }
};

/** Drops a removed network camera's sign-in from this phone; a store error is logged, never thrown. */
export const forgetCameraSignIn: ForgetCameraSignIn = async (camera) => {
  if (!isVenueNetworkCameraKind(camera.kind) || !camera.network) return;
  try {
    await forgetCameraCredentials(camera.network.host, cameraPortOf(camera.network.port));
  } catch (error) {
    logs.mobileApp.warn('venue-smart', 'cameraSignInForget', { name: errorName(error) });
  }
};
