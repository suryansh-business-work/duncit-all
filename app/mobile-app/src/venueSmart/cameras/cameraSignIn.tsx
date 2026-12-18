import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import type {
  CameraSignInFieldsComponent,
  ForgetCameraSignIn,
  RememberCameraSignIn,
} from './cameraSignIn.types';

/**
 * A network camera's sign-in in the Duncit app: there is nowhere to keep it,
 * so no fields — one line says it is typed on the phone that runs the camera.
 * Venue Studio swaps this specifier (`@/venueSmart/cameras/cameraSignIn`) for
 * its fields and its secure store (metro, jest and tsconfig agree).
 */
export const CameraSignInFields: CameraSignInFieldsComponent = () => {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  return (
    <XStack gap={8} alignItems="center">
      <MaterialIcons name="lock-outline" size={18} color={muted} />
      <Text testID="venue-smart-camera-password-note" flex={1} fontSize={13} color="$muted">
        {t('venueSmartCameras.cameras.form.passwordStays')}
      </Text>
    </XStack>
  );
};

/** The Duncit app has no place for a sign-in: one read from a camera's QR is dropped. */
export const keepsCameraSignIn: boolean = false;

/** Nothing to keep: the Duncit app never holds a camera's sign-in. */
export const rememberCameraSignIn: RememberCameraSignIn = async () => true;

/** Nothing to forget. */
export const forgetCameraSignIn: ForgetCameraSignIn = async () => undefined;
